import { Fragment, useCallback, useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Checkbox from '@mui/material/Checkbox';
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
import EventOutlined from '@mui/icons-material/EventOutlined';
import { useAuth } from '../state/auth';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import GridViewOutlined from '@mui/icons-material/GridViewOutlined';
import GridOnOutlined from '@mui/icons-material/GridOnOutlined';
import PictureAsPdfOutlined from '@mui/icons-material/PictureAsPdfOutlined';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import SearchOffRounded from '@mui/icons-material/SearchOffRounded';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import AccountBalanceWalletOutlined from '@mui/icons-material/AccountBalanceWalletOutlined';
import { EmptyState } from '../components/ui/blocks';
import { StatusChip } from '../components/ui/StatusChip';
import { SignalShell } from '../components/signal/SignalShell';
import { SignalSidePanel } from '../components/signal/SignalSidePanel';
import { SignalStat } from '../components/signal/SignalStat';
import { SignalSplitChart } from '../components/signal/SignalSplitChart';
import { SignalTable, type SignalColumn } from '../components/signal/SignalTable';
import { SignalLink } from '../components/signal/SignalLink';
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
import { qboAmount, qboDate, reportPeriodFor } from '../utils/transactionReportCsv';
import { invoiceNumberQbo } from '../utils/ledger';
import { billInvoiceIds } from '../utils/bills';
import { LATENCY, useSimulatedLoad } from '../utils/simulate';
import { billDueDays, billDueLabelFor, billLines, franchiseVendor, invoiceDigits, qboBillNumber, vendorLabel } from '../utils/qboBill';
import { exportPdf, exportTransactionReport, REPORT_COMPANY, type ExportCell, type ExportTable, type TransactionRow } from '../utils/reportExport';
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
type TxLine = TransactionRow & { key: string; balance: number; franchiseId: string; invoiceId?: string; billId?: string };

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
export default function FranchiseReportPage({ franchiseIds }: { franchiseIds: string[] }) {
  const { franchises, invoices, bills, companies, companyName, franchiseName, getInvoice, approveInvoices } = useFas();
  const notify = useToast();
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(() => new Set());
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
  const [colsAnchor, setColsAnchor] = useState<HTMLElement | null>(null);
  const [exportAnchor, setExportAnchor] = useState<HTMLElement | null>(null);
  const owned = useMemo(() => franchises.filter((f) => franchiseIds.includes(f.id)), [franchises, franchiseIds]);
  /** An owner of several franchises sees them all together ("") or picks one. */
  const [selectedId, setSelectedId] = useState(() => (franchiseIds.length > 1 ? '' : (franchiseIds[0] ?? '')));
  const franchise = owned.find((f) => f.id === selectedId) ?? (owned.length === 1 ? owned[0] : undefined);
  const consolidated = !franchise && owned.length > 1;
  const scopeIds = useMemo(() => (franchise ? [franchise.id] : owned.map((f) => f.id)), [franchise, owned]);
  const scopeKey = scopeIds.join(',');
  /** The header's dates: all dates until a range or Today / This month is picked. */
  const [range, setRange] = useState<DateRange | null>(null);
  const [search, setSearch] = useState('');
  const [paid, setPaid] = useState<'' | 'paid' | 'unpaid'>('');
  const [billFilter, setBillFilter] = useState<BillFilter>('');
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
  /** Only one side panel at a time. */
  const openBillPanel = (id: string) => {
    setOpenInvoiceId(null);
    setOpenBillId(id);
  };
  const openInvoicePanel = (id: string) => {
    setOpenBillId(null);
    setOpenInvoiceId(id);
  };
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
    const amountQ = q.replace(/[$,\s]/g, '');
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
        const hit =
          !q ||
          `${inv.number} ${invoiceNumberQbo(inv.number)} ${billNos} ${customer} ${li.description}`.toLowerCase().includes(q) ||
          (/^\d+(\.\d*)?$/.test(amountQ) && (amount.toFixed(2).startsWith(amountQ) || round2(invoiceGross(inv)).toFixed(2).startsWith(amountQ)));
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
      render: (r) => (
        <SignalLink label={`Open invoice ${invoiceNumberQbo(r.inv.number)}`} onClick={() => openInvoicePanel(r.inv.id)}>
          {invoiceNumberQbo(r.inv.number)}
        </SignalLink>
      ),
    },
    ...(consolidated ? [{ id: 'franchise', label: 'Franchise', render: (r: Line) => franchiseName(r.inv.franchiseId), exportValue: (r: Line) => franchiseName(r.inv.franchiseId) }] : []),
    { id: 'customer', label: 'Customer', render: (r) => r.customer, exportValue: (r) => r.customer },
    { id: 'invoiceDate', label: 'Invoice date', render: (r) => formatDate(r.inv.invoiceDate), exportValue: (r) => formatDate(r.inv.invoiceDate) },
    {
      id: 'invoiceStatus',
      label: 'Payment',
      info: 'Whether your customer has paid',
      exportValue: (r) => (r.inv.paidStatus === 'paid' ? 'Paid' : 'Unpaid'),
      render: (r) => <StatusChip tone={r.inv.paidStatus === 'paid' ? 'success' : 'yellow'} label={r.inv.paidStatus === 'paid' ? 'Paid' : 'Unpaid'} />,
    },
    {
      id: 'bill',
      label: 'Bill #',
      info: 'The bill that pays you for this invoice',
      exportValue: (r) => (r.bills.length ? r.bills.map(qboBillNumber).join(', ') : 'Unbilled'),
      render: (r) =>
        r.bills.length
          ? r.bills.map((b, i) => (
              <Fragment key={b.id}>
                {i > 0 && ', '}
                <SignalLink label={`View bill ${qboBillNumber(b)}`} onClick={() => openBillPanel(b.id)}>
                  {qboBillNumber(b)}
                </SignalLink>
              </Fragment>
            ))
          : 'Unbilled',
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
      info: 'Whether Home Office has paid you',
      exportValue: (r) => (r.bills.length ? billStatusOf(r) : ''),
      render: (r) => {
        if (!r.bills.length) return '—';
        const m = PAYOUT_META_E[billStateOf(r.inv) === 'paid' ? 'paid' : 'unpaid'];
        return <StatusChip tone={m.tone} label={m.label} />;
      },
    },
    { id: 'amount', label: 'Amount', strong: true, info: 'The invoice total.', render: (r) => formatMoney(r.split.gross), total: formatMoney(sumInv((r) => r.split.gross)), exportValue: (r) => r.split.gross, money: true, exportTotal: sumInv((r) => r.split.gross) },
    { id: 'balance', label: 'Balance', info: 'Running total', render: (r) => formatMoney(r.balance), exportValue: (r) => r.balance, money: true },
    {
      id: 'royalty',
      label: royaltyRates.length === 1 ? `Royalty (${royaltyRates[0]}%)` : 'Royalty (%)',
      info: 'Home Office share at your royalty rate',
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
      info: 'Amount minus royalty and fees',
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
      for (const l of lines.filter((x) => x.inv.franchiseId === f.id))
        rows.push({ key: l.key, order: 0, franchiseId: f.id, invoiceId: l.inv.id, num: invoiceNumberQbo(l.inv.number), date: l.inv.invoiceDate, type: 'Invoice', name: l.customer, description: l.description, amount: round2(l.split.gross), balance: 0, arPaid: l.inv.paidStatus === 'paid' ? 'Paid' : 'Unpaid' });
      for (const b of myBills.filter((x) => x.franchiseId === f.id && inRange.contains(x.billDate))) {
        const ids = billInvoiceIds(b);
        if (filtered && !ids.some((id) => shownIds.has(id))) continue;
        const covered = ids.map((id) => getInvoice(id)).filter((i): i is Invoice => !!i);
        for (const g of billLines(b, covered, f).groups) {
          const digits = invoiceDigits(invoiceNumberQbo(g.invoice.number));
          for (const line of g.lines.filter((x) => x.kind === 'payment' || x.kind === 'retained'))
            rows.push({ key: `${b.id}:${g.invoice.id}:${line.kind}`, order: 1, franchiseId: f.id, billId: b.id, num: qboBillNumber(b), date: b.billDate, type: 'Bill', name: vendorLabel(vendor), description: `${digits} ${line.kind === 'payment' ? 'Payment' : 'Royalty/Service Fee'}`, amount: -line.amount, balance: 0 });
        }
      }
      rows.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
      let balance = 0;
      for (const r of rows) r.balance = balance = round2(balance + r.amount);
      return { code: vendor.code, rows };
    });
  }, [paid, billFilter, search, companyId, lines, franchise, owned, myBills, inRange, getInvoice]);
  const txRows = useMemo(() => txGroups.flatMap((g) => g.rows), [txGroups]);
  const period = reportPeriodFor(range, txRows.map((r) => r.date));

  const sumNum = (f: (r: TxLine) => number) => round2(txRows.reduce((t, r) => t + f(r), 0));
  const tableColumns: ReportColumn[] = [
    {
      id: 'num',
      label: 'Num',
      strong: true,
      info: 'Invoice or bill number. Click to open it.',
      exportValue: (r) => r.num,
      render: (r) => r.num,
    },
    ...(consolidated ? [{ id: 'franchise', label: 'Franchise', info: 'Which of your franchises this belongs to', render: (r: TxLine) => franchiseName(r.franchiseId), exportValue: (r: TxLine) => franchiseName(r.franchiseId) }] : []),
    { id: 'date', label: 'Transaction date', info: 'Invoice date, or the date the bill was created', render: (r) => qboDate(r.date), exportValue: (r) => qboDate(r.date) },
    { id: 'type', label: 'Transaction type', info: 'Invoice: billed to your customer. Bill: Home Office paying you out.', render: (r) => r.type, exportValue: (r) => r.type },
    { id: 'name', label: 'Name', maxWidth: 180, info: 'Customer on an invoice, or your vendor name on a bill', render: (r) => r.name, exportValue: (r) => r.name },
    { id: 'description', label: 'Description', maxWidth: 200, info: 'Invoice line item, or the invoice a bill line pays', render: (r) => r.description, exportValue: (r) => r.description },
    { id: 'arPaid', label: 'A/R paid', info: 'Whether your customer has paid the invoice', render: (r) => (r.arPaid ? <StatusChip tone={r.arPaid === 'Paid' ? 'success' : 'yellow'} label={r.arPaid} /> : '—'), exportValue: (r) => r.arPaid ?? '' },
    { id: 'amount', label: 'Amount', shaded: true, strong: true, info: 'Invoice lines add; bill lines (your payout and royalty/fees) subtract', render: (r) => qboAmount(r.amount), total: formatMoney(sumNum((r) => r.amount)), exportValue: (r) => r.amount, money: true, exportTotal: sumNum((r) => r.amount) },
    { id: 'balance', label: 'Balance', info: 'Running total of Amount, oldest first', render: (r) => qboAmount(r.balance), exportValue: (r) => r.balance, money: true },
  ];
  const shownColumns = tableColumns.filter((c) => !hiddenCols.has(c.id));
  const shownInvoiceColumns = invoiceColumns.filter((c) => !hiddenCols.has(c.id));
  const menuColumns: { id: string; label: string }[] = view === 'a' ? invoiceColumns : tableColumns;

  /** The table as shown (its columns, rows and totals) for the PDF. */
  const tableOf = <R,>(cols: ReportColumn<R>[], rows: R[]): ExportTable => ({
    title: 'Transaction Report',
    subtitle: [franchise ? `${franchise.name} · ${franchiseVendor(franchise).name ?? franchise.territory}` : consolidated ? `All franchises · ${owned.map((f) => f.name).join(', ')}` : '', period].filter(Boolean).join(' · '),
    headers: cols.map((c) => c.label),
    money: cols.map((c) => !!c.money),
    rows: rows.map((r) => cols.map((c) => c.exportValue(r))),
    totals: cols.map((c, i) => (i === 0 ? 'Total' : (c.exportTotal ?? null))),
  });
  const reportTable = () => (view === 'a' ? tableOf(shownInvoiceColumns, invoiceRows) : tableOf(shownColumns, txRows));
  const reportFile = franchise ? `${franchiseVendor(franchise).code} Transaction Report` : 'Transaction Report';
  const transactionReport = () => ({ company: REPORT_COMPANY, period, groups: txGroups });

  const getInvoiceShown = useCallback((id: string) => {
    const inv = getInvoice(id);
    return inv ? { ...inv, number: invoiceNumberQbo(inv.number) } : undefined;
  }, [getInvoice]);

  const count = (p: 'paid' | 'unpaid') => periodInvoices.filter((i) => i.paidStatus === p).length;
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
      <Box component="span" aria-hidden sx={{ width: 24, height: 24, borderRadius: '50%', bgcolor: sg.accentSoft, color: sg.accent, fontSize: 11, fontWeight: 700, display: 'inline-grid', placeItems: 'center' }}>
        {ownerName.slice(0, 1).toUpperCase()}
      </Box>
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

  // Tooltips that say what the numbers mean right now, in plain words.
  const n = (x: number) => x.toLocaleString();
  const plural = (x: number, one: string) => `${n(x)} ${x === 1 ? one : `${one}s`}`;
  const share = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);
  const invoiceCount = stats.paidInvoices + stats.unpaidInvoices;
  const billCount = stats.paidBills + stats.unpaidBills;
  const invoicesTip = !invoiceCount
    ? 'No invoices for these dates.'
    : !stats.unpaidInvoices
      ? `Your customers have paid all ${plural(invoiceCount, 'invoice')}.`
      : `Your customers have paid ${n(stats.paidInvoices)} of ${plural(invoiceCount, 'invoice')} (${share(stats.paidInvoices, invoiceCount)}%). ${n(stats.unpaidInvoices)} ${stats.unpaidInvoices === 1 ? 'is' : 'are'} still waiting for payment.`;
  const billsTip = !billCount
    ? 'No bills for these dates yet.'
    : !stats.unpaidBills
      ? `Home Office has paid you for all ${plural(billCount, 'bill')}.`
      : `Home Office has paid you for ${n(stats.paidBills)} of ${plural(billCount, 'bill')} (${share(stats.paidBills, billCount)}%). ${n(stats.unpaidBills)} ${stats.unpaidBills === 1 ? 'is' : 'are'} still to be paid.`;
  const paidTip = stats.paidBills ? `Money Home Office has already paid you, across ${plural(stats.paidBills, 'bill')}.` : 'Home Office hasn\'t paid you for any bills in these dates yet.';
  const unpaidTip = stats.unpaidBills ? `Money Home Office still owes you, across ${plural(stats.unpaidBills, 'bill')}.` : 'Nothing is owed to you right now.';

  const statItems = [
    { icon: <AccountBalanceWalletOutlined />, info: paidTip, label: 'Paid amount', value: formatMoney(stats.paidBillAmount), color: colors.greenText },
    { icon: <AccountBalanceWalletOutlined />, info: unpaidTip, label: 'Unpaid amount', value: formatMoney(stats.unpaidBillAmount), color: colors.amber },
  ];

  const gutter = { xs: '16px', md: `${sgSize.gutter}px` };
  const emptyState =
                search.trim() ? (
                  <SheetEmpty
                    icon={<SearchOffRounded />}
                    title={`No results for "${search.trim()}"`}
                    description="Check the invoice number, customer, item or amount and try again."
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
      side={
        <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: { md: '100%' } }}>
        {franchiseList}
        {consolidated ? (
          <SignalSidePanel
            loading={panelLoading}
            title="All franchises"
            rows={[
              { icon: <StorefrontOutlined />, label: 'Franchises', value: owned.map((o) => o.name).join(', ') },
              ...(ownerName ? [{ icon: <PersonOutlineRounded />, label: 'Owner', value: ownerBadge }] : []),
              { icon: <GroupOutlined />, label: 'Customers', value: String(myCompanies.length) },
              { icon: <PercentRounded />, label: 'Royalty rate', value: [...new Set(owned.map((o) => `${o.royaltyPct ?? 0}%`))].join(' / ') },
            ]}
          />
        ) : franchise && (
          <SignalSidePanel
            loading={panelLoading}
            title={franchise.name}
            rows={[
              { icon: <StorefrontOutlined />, label: 'Franchise', value: franchise.name },
              ...(ownerName ? [{ icon: <PersonOutlineRounded />, label: 'Owner', value: ownerBadge }] : []),
              { icon: <BusinessOutlined />, label: 'Name', value: franchiseVendor(franchise).name ?? '—' },
              { icon: <MapOutlined />, label: 'Location', value: franchise.territory },
              { icon: <GroupOutlined />, label: 'Customers', value: String(myCompanies.length) },
              { icon: <PercentRounded />, label: 'Royalty rate', value: `${franchise.royaltyPct ?? 0}%` },
              ...((franchise.feePct ?? 0) > 0 ? [{ icon: <PercentRounded />, label: 'Territory fee', value: `${franchise.feePct}%` }] : []),
              ...((franchise.serviceFeePct ?? 0) > 0 ? [{ icon: <PercentRounded />, label: 'Service fee', value: `${franchise.serviceFeePct}%` }] : []),
              { icon: <EventOutlined />, label: 'Payout terms', value: billDueLabelFor(billDueDays(franchise)) },
            ]}
          />
        )}
        <Box sx={{ mt: 'auto', px: gutter, pt: '16px', pb: '20px' }}>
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
        </Box>
      }
    >
      {!owned.length ? (
        <EmptyState title="Franchise not found" description="This account isn't linked to a franchise. Contact the Home Office." />
      ) : (
        <>
          {/* Header: the heading on the left, the dates and Export on the right. */}
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', px: gutter, py: '16px', borderBottom: `1px solid ${sg.line}` }}>
            <Typography component="h1" sx={{ fontFamily: 'inherit', fontSize: 18, fontWeight: 600, lineHeight: '28px', color: sg.heading }}>
              Transactions
            </Typography>
            {/* The dates, then Export on their right. */}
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
            </Box>
          </Box>

          {/* Stats: one row of three, a full-height rule between them. */}
          <Box
            sx={{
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

          {/* The report: search and filters on the left, Customize on the right; then the table. */}
          <Box sx={{ px: gutter, pt: '24px', pb: '32px' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', mb: '13px' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <SheetSearch value={search} onChange={setSearch} placeholder="Search number, customer, item or amount" />
                <PlainFilter
                  ariaLabel="Invoice status"
                  value={paid}
                  onChange={setPaid}
                  options={[
                    { value: '' as const, label: 'All invoices', count: periodInvoices.length },
                    { value: 'paid' as const, label: 'Paid', count: count('paid') },
                    { value: 'unpaid' as const, label: 'Unpaid', count: count('unpaid') },
                  ]}
                />
                <PlainFilter
                  ariaLabel="Bill"
                  value={billFilter}
                  onChange={setBillFilter}
                  options={[
                    { value: '' as const, label: 'All bills', count: periodInvoices.length },
                    { value: 'paid' as const, label: 'Paid bills', count: periodInvoices.filter((i) => billStateOf(i) === 'paid').length },
                    { value: 'unpaid' as const, label: 'Unpaid bills', count: periodInvoices.filter((i) => billStateOf(i) === 'unpaid').length },
                    { value: 'unbilled' as const, label: 'Unbilled', count: periodInvoices.filter((i) => billStateOf(i) === 'unbilled').length },
                  ]}
                />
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
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Button
                  variant="outlined"
                  color="secondary"
                  startIcon={<GridViewOutlined sx={{ fontSize: '16px !important', color: sg.value }} />}
                  aria-haspopup="menu"
                  aria-expanded={!!colsAnchor}
                  onClick={(e) => setColsAnchor(e.currentTarget)}
                  sx={{ height: 36, fontSize: 13 }}
                >
                  Customize
                </Button>
                <Menu
                  anchorEl={colsAnchor}
                  open={!!colsAnchor}
                  onClose={() => setColsAnchor(null)}
                  anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                  transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                >
                  {menuColumns.map((c, i) => {
                    // The number always shows, so every row can be opened.
                    const locked = i === 0;
                    const on = !hiddenCols.has(c.id);
                    return (
                      <MenuItem
                        key={c.id}
                        dense
                        disabled={locked}
                        onClick={() =>
                          setHiddenCols((prev) => {
                            const next = new Set(prev);
                            if (next.has(c.id)) next.delete(c.id);
                            else next.add(c.id);
                            return next;
                          })
                        }
                      >
                        <Checkbox size="small" checked={on} sx={{ p: 0.5, mr: 1 }} slotProps={{ input: { 'aria-label': c.label } }} />
                        {c.label}
                      </MenuItem>
                    );
                  })}
                </Menu>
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
                      exportTransactionReport(`${reportFile}.xlsx`, transactionReport()).catch(() => notify('Couldn’t create the Excel file'));
                    }}
                  >
                    <ListItemIcon><GridOnOutlined fontSize="small" /></ListItemIcon>
                    <ListItemText>Excel (.xlsx)</ListItemText>
                  </MenuItem>
                  <MenuItem
                    onClick={() => {
                      setExportAnchor(null);
                      exportPdf(reportTable());
                    }}
                  >
                    <ListItemIcon><PictureAsPdfOutlined fontSize="small" /></ListItemIcon>
                    <ListItemText>PDF</ListItemText>
                  </MenuItem>
                </Menu>
              </Box>
            </Box>
            {view === 'a' ? (
              <SignalTable
                columns={shownInvoiceColumns}
                rows={invoiceRows}
                rowKey={(r) => r.key}
                loading={loading}
                onRowClick={(r) => openInvoicePanel(r.inv.id)}
                isActive={(r) => r.inv.id === openInvoiceId || r.bills.some((b) => b.id === openBillId)}
                empty={emptyState}
              />
            ) : (
            <SignalTable
              columns={shownColumns}
              rows={txRows}
              rowKey={(r) => r.key}
              loading={loading}
              onRowClick={(r) => (r.billId ? openBillPanel(r.billId) : r.invoiceId && openInvoicePanel(r.invoiceId))}
              isActive={(r) => (!!r.invoiceId && r.invoiceId === openInvoiceId) || (!!r.billId && r.billId === openBillId)}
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
