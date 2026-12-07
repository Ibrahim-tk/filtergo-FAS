import { useCallback, useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import InfoOutlined from '@mui/icons-material/InfoOutlined';
import SearchOffRounded from '@mui/icons-material/SearchOffRounded';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import { AppShell } from '../components/layout/AppShell';
import { EmptyState } from '../components/ui/blocks';
import { WorkspaceBody, WorkspaceHeader, WorkspaceShell } from '../components/ui/WorkspaceShell';
import { StatusChip } from '../components/ui/StatusChip';
import { Kpi } from '../components/fas/FranchiseDetailHeader';
import { PeriodNavigator } from '../components/fas/PeriodNavigator';
import { InvoiceDocDrawer } from '../components/fas/InvoiceDocDrawer';
import { BillReviewDrawer } from '../components/fas/BillReviewDrawer';
import { SheetTable, type SheetColumn } from '../components/fas/SheetTable';
import { PlainFilter, SheetSearch } from '../components/fas/SheetFilters';
import { SheetEmpty } from '../components/fas/SheetEmpty';
import { CellLink } from '../components/fas/CellLink';
import { APPROVAL_META_E, PAYOUT_META_E, approvalOf, rateColE } from '../components/fas/sheetFormat';
import { useFas } from '../state/fasStore';
import { customRange, type DateRange } from '../utils/period';
import { computePayable, formatDate, formatMoney, invoiceGross, lineItemTotal, round2 } from '../utils/payable';
import { invoiceNumberQbo } from '../utils/ledger';
import { billInvoiceIds } from '../utils/bills';
import { billDueDate, billDueDays, billDueLabelFor, franchiseVendor, qboBillNumber } from '../utils/qboBill';
import { colors } from '../theme/tokens';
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

type BillFilter = '' | 'paid' | 'unpaid' | 'unbilled';

const everything = { contains: (d?: string) => !!d };
const noop = () => undefined;
const DAY_MS = 86_400_000;
const daysBetween = (from: string, to: string) => Math.round((new Date(`${to}T00:00:00`).getTime() - new Date(`${from}T00:00:00`).getTime()) / DAY_MS);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The franchise's name in the page title, with its details behind an info icon. */
function FranchiseTitle({ name, rows }: { name: string; rows: [string, string][] }) {
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, minWidth: 0 }}>
      {name}
      <Tooltip
        placement="bottom-start"
        title={
          <Box sx={{ p: 0.5, minWidth: 240 }}>
            {rows.map(([label, value]) => (
              <Box key={label} sx={{ display: 'grid', gridTemplateColumns: '110px minmax(0, 1fr)', columnGap: 1.5, py: 0.35 }}>
                <Typography sx={{ fontSize: 12, color: 'rgba(255, 255, 255, 0.6)' }}>{label}</Typography>
                <Typography sx={{ fontSize: 12, color: '#fff', fontWeight: 500 }}>{value}</Typography>
              </Box>
            ))}
          </Box>
        }
      >
        <Box
          component="span"
          tabIndex={0}
          role="img"
          aria-label={`${name} details`}
          sx={{
            display: 'inline-flex',
            color: colors.ink500,
            cursor: 'help',
            borderRadius: '50%',
            '&:hover, &:focus-visible': { color: colors.ink700 },
            '&:focus-visible': { outline: `2px solid ${colors.green}`, outlineOffset: 1 },
          }}
        >
          <InfoOutlined sx={{ fontSize: 18 }} />
        </Box>
      </Tooltip>
    </Box>
  );
}

/**
 * The franchise owner's FAS view: their own franchise only, in one table. Each row is an invoice line
 * (QuickBooks' Transaction Report) with its royalty split and the bill that pays it out. Everything is view only.
 */
export default function FranchiseReportPage({ franchiseId }: { franchiseId: string }) {
  const { franchises, invoices, bills, companies, companyName, franchiseName, getInvoice } = useFas();
  const franchise = franchises.find((f) => f.id === franchiseId);
  const [range, setRange] = useState<DateRange | null>(null);
  const [search, setSearch] = useState('');
  const [paid, setPaid] = useState<'' | 'paid' | 'unpaid'>('');
  const [billFilter, setBillFilter] = useState<BillFilter>('');
  const [openInvoiceId, setOpenInvoiceId] = useState<string | null>(null);
  const [openBillId, setOpenBillId] = useState<string | null>(null);

  const inRange = useMemo(() => (range ? customRange(range) : everything), [range]);
  const myInvoices = useMemo(() => invoices.filter((i) => i.franchiseId === franchiseId), [invoices, franchiseId]);
  const myBills = useMemo(() => bills.filter((b) => b.franchiseId === franchiseId), [bills, franchiseId]);
  const periodInvoices = useMemo(() => myInvoices.filter((i) => inRange.contains(i.invoiceDate)), [myInvoices, inRange]);
  /** Bills per invoice, oldest first. */
  const billsByInvoice = useMemo(() => {
    const map = new Map<string, Bill[]>();
    for (const b of [...myBills].sort((x, y) => x.billDate.localeCompare(y.billDate) || x.id.localeCompare(y.id)))
      for (const id of billInvoiceIds(b)) map.set(id, [...(map.get(id) ?? []), b]);
    return map;
  }, [myBills]);
  /** Where an invoice's payout stands: not billed yet, billed and paid to the franchise, or billed and not yet paid. */
  const dueDateOf = useCallback((b: Bill) => billDueDate(b, franchise), [franchise]);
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

  /**
   * Header stats for the selected dates. Money: sales, collected, owed, royalty & fees, paid out, waiting to be paid.
   * Counts and frequency: customers, average invoice, how often payouts land and how long they take.
   */
  const stats = useMemo(() => {
    let sales = 0;
    let collected = 0;
    let owed = 0;
    let owedCount = 0;
    let retained = 0;
    const customers = new Set<string>();
    for (const inv of periodInvoices) {
      const g = invoiceGross(inv);
      const split = computePayable(g, inv.royaltyPct, inv.feePct, inv.serviceFeePct ?? 0);
      sales += g;
      retained += split.royalty + split.fees + split.service;
      customers.add(inv.companyId);
      if (inv.paidStatus === 'paid') collected += g;
      else {
        owed += g;
        owedCount += 1;
      }
    }
    const payouts = myBills.filter((b) => inRange.contains(b.paidOn));
    // Waiting to be paid: billed but not paid out yet, as of today (not limited to the dates).
    const waiting = myBills.filter((b) => !b.paidOn);
    // Payout frequency: the average gap between payout days in the dates.
    const days = [...new Set(payouts.map((b) => b.paidOn!))].sort();
    const every = days.length > 1 ? Math.round(daysBetween(days[0], days[days.length - 1]) / (days.length - 1)) : null;
    const lag = payouts.length ? Math.round(payouts.reduce((t, b) => t + daysBetween(b.invoiceDate, b.paidOn!), 0) / payouts.length) : null;
    return {
      sales: round2(sales),
      count: periodInvoices.length,
      collected: round2(collected),
      owed: round2(owed),
      owedCount,
      retained: round2(retained),
      paidOut: round2(payouts.reduce((t, b) => t + b.amount, 0)),
      payoutCount: payouts.length,
      waiting: round2(waiting.reduce((t, b) => t + b.amount, 0)),
      waitingCount: waiting.length,
      customers: customers.size,
      avgInvoice: periodInvoices.length ? round2(sales / periodInvoices.length) : 0,
      every,
      lag,
    };
  }, [periodInvoices, myBills, inRange]);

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
          (/^\d+(\.\d*)?$/.test(amountQ) && amount.toFixed(2).startsWith(amountQ));
        if (!hit) continue;
        balance = round2(balance + amount);
        const split = computePayable(amount, inv.royaltyPct, inv.feePct, inv.serviceFeePct ?? 0);
        out.push({ key: `${inv.id}:${li.id}`, inv, first, customer, description: li.description, split, balance, bills: covering });
        first = false;
      }
    }
    return out;
  }, [periodInvoices, paid, billFilter, billStateOf, billsByInvoice, search, companyName]);

  // Frozen: the transaction date, then the bill that pays the line out (a tag that opens it).
  const pinned: SheetColumn<Line>[] = [
    { id: 'date', label: 'Date', width: 130, weight: 600, color: colors.ink, value: (r) => formatDate(r.inv.invoiceDate) },
    {
      id: 'bill',
      label: 'Bill',
      width: 220,
      value: (r) => r.bills.map(qboBillNumber).join(', '),
      render: (r) => {
        if (!r.bills.length) return <StatusChip tone="warning" label="Unbilled" />;
        const [firstBill, ...rest] = r.bills;
        return (
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
            <CellLink pill color={colors.gray900} label={`Open bill ${qboBillNumber(firstBill)}`} onClick={() => openBillPanel(firstBill.id)}>
              {qboBillNumber(firstBill)}
            </CellLink>
            {rest.length > 0 && (
              <Tooltip title={rest.map(qboBillNumber).join(', ')}>
                <Box
                  component="span"
                  aria-label={`${rest.length} more bills: ${rest.map(qboBillNumber).join(', ')}`}
                  sx={{ display: 'inline-flex', alignItems: 'center', height: 24, px: 1, borderRadius: '999px', bgcolor: colors.surface, color: colors.ink700, fontSize: 12, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}
                >
                  +{rest.length}
                </Box>
              </Tooltip>
            )}
          </Box>
        );
      },
    },
  ];
  // Transaction, then the split, then the bill. A fee column shows by default only when the franchise is charged it.
  const columns = useMemo<SheetColumn<Line>[]>(() => {
    const pcts = (k: 'royaltyPct' | 'feePct' | 'serviceFeePct') => myInvoices.map((i) => i[k] ?? 0);
    const has = (k: 'royaltyPct' | 'feePct' | 'serviceFeePct') => pcts(k).some((p) => p > 0);
    /** The bill the row's bill columns describe: the latest one when the invoice is paid out in installments. */
    const lastBill = (r: Line) => r.bills[r.bills.length - 1];
    const cols: (SheetColumn<Line> | false)[] = [
      {
        id: 'invoice',
        label: 'Invoice',
        width: 140,
        value: (r) => invoiceNumberQbo(r.inv.number),
        render: (r) => (
          <CellLink pill color={colors.gray900} label={`Open invoice ${invoiceNumberQbo(r.inv.number)}`} onClick={() => openInvoicePanel(r.inv.id)}>
            {invoiceNumberQbo(r.inv.number)}
          </CellLink>
        ),
      },
      { id: 'type', label: 'Transaction type', value: () => 'Invoice' },
      { id: 'name', label: 'Name', strong: true, weight: 500, value: (r) => r.customer },
      { id: 'description', label: 'Description', value: (r) => r.description },
      { id: 'amount', label: 'Original amount', money: true, strong: true, value: (r) => r.split.gross },
      { id: 'royalty', ...rateColE('Royalty', pcts('royaltyPct')), money: true, value: (r) => r.split.royalty },
      { id: 'territory', ...rateColE('Territory', pcts('feePct')), money: true, defaultVisible: has('feePct'), value: (r) => r.split.fees },
      has('serviceFeePct') && { id: 'service', ...rateColE('Service', pcts('serviceFeePct')), money: true, value: (r) => r.split.service },
      { id: 'share', label: 'Net payable', money: true, strong: true, weight: 400, value: (r) => r.split.payable },
      { id: 'balance', label: 'Balance', money: true, noTotal: true, value: (r) => r.balance },
      {
        id: 'paid',
        label: 'A/R paid',
        value: (r) => (r.inv.paidStatus === 'paid' ? 'Paid' : 'Unpaid'),
        render: (r) => <StatusChip tone={r.inv.paidStatus === 'paid' ? 'success' : 'yellow'} label={r.inv.paidStatus === 'paid' ? 'Paid' : 'Unpaid'} />,
      },
      { id: 'invoiceDue', label: 'Invoice due', defaultVisible: false, value: (r) => formatDate(r.inv.dueDate) },
      { id: 'billDate', label: 'Bill date', value: (r) => (lastBill(r) ? formatDate(lastBill(r).billDate) : undefined) },
      { id: 'billDue', label: 'Bill due', defaultVisible: false, value: (r) => (lastBill(r) ? formatDate(dueDateOf(lastBill(r))) : undefined) },
      {
        id: 'approval',
        label: 'Approval',
        value: (r) => (lastBill(r) ? APPROVAL_META_E[approvalOf(lastBill(r))].label : undefined),
        render: (r) => {
          const b = lastBill(r);
          if (!b) return <Box component="span" sx={{ color: colors.ink500 }}>—</Box>;
          const m = APPROVAL_META_E[approvalOf(b)];
          return <StatusChip tone={m.tone} label={m.label} />;
        },
      },
      {
        id: 'billStatus',
        label: 'Bill status',
        value: (r) => (r.bills.length ? PAYOUT_META_E[billStateOf(r.inv) === 'paid' ? 'paid' : 'unpaid'].label : undefined),
        render: (r) => {
          if (!r.bills.length) return <Box component="span" sx={{ color: colors.ink500 }}>—</Box>;
          const m = PAYOUT_META_E[billStateOf(r.inv) === 'paid' ? 'paid' : 'unpaid'];
          return <StatusChip tone={m.tone} label={m.label} />;
        },
      },
      { id: 'paidOn', label: 'Paid on', value: (r) => (lastBill(r)?.paidOn ? formatDate(lastBill(r).paidOn) : undefined) },
    ];
    return cols.filter((c): c is SheetColumn<Line> => !!c);
  }, [myInvoices, billStateOf, dueDateOf]);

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

  return (
    <AppShell crumbs={[{ label: 'FAS' }]}>
      <WorkspaceShell>
        <WorkspaceHeader
          title={
            franchise ? (
              <FranchiseTitle
                name={franchise.name}
                rows={[
                  ['Legal name', franchiseVendor(franchise).name ?? '—'],
                  ['Territory', franchise.territory],
                  ['Customers', String(companies.filter((c) => c.franchiseId === franchiseId).length)],
                  ['Royalty', `${franchise.royaltyPct ?? 0}%`],
                  ...((franchise.feePct ?? 0) > 0 ? [['Territory fee', `${franchise.feePct}%`] as [string, string]] : []),
                  ...((franchise.serviceFeePct ?? 0) > 0 ? [['Service fee', `${franchise.serviceFeePct}%`] as [string, string]] : []),
                  ['Bill due date', billDueLabelFor(billDueDays(franchise))],
                ]}
              />
            ) : (
              'FAS'
            )
          }
          gutter={4}
          actions={<PeriodNavigator onChange={setRange} />}
        />
        <WorkspaceBody scroll={false}>
          {!franchise ? (
            <EmptyState title="Franchise not found" description="This account isn't linked to a franchise. Contact the Home Office." />
          ) : (
            <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', bgcolor: colors.paper }}>
              {/* Stats run edge to edge: five a row on wide screens, money on top, counts and frequency below. */}
              <Box
                sx={{
                  flexShrink: 0,
                  display: 'grid',
                  gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(5, minmax(0, 1fr))' },
                  bgcolor: colors.rowHover,
                  borderBottom: `1px solid ${colors.line}`,
                  px: 2,
                  '& > *': { py: 2 },
                  // A row starts without the divider in front of it; each later row gets a rule above.
                  // (Small screens: two a row. Wide screens: five a row; the later rule wins on overlap.)
                  '& > :nth-of-type(2n+1)::before': { display: { xs: 'none', md: 'block' } },
                  '& > :nth-of-type(5n+1)::before': { display: { md: 'none' } },
                  '& > :nth-of-type(n+3)': { borderTop: { xs: `1px solid ${colors.line}`, md: 'none' } },
                  '& > :nth-of-type(n+6)': { borderTop: { md: `1px solid ${colors.line}` } },
                }}
              >
                <Kpi dotColumn={colors.blue} info="Everything you invoiced customers in the selected dates." status={`Total sales · ${stats.count}`} value={formatMoney(stats.sales)} />
                <Kpi dotColumn={colors.green} info="Invoices your customers have paid, in the selected dates." status="Collected" value={formatMoney(stats.collected)} valueColor={colors.greenText} />
                <Kpi dotColumn={colors.amber} info="Invoices your customers haven't paid yet, in the selected dates." status={`Customers owe · ${stats.owedCount}`} value={formatMoney(stats.owed)} />
                <Kpi dotColumn={colors.red} info="Royalty and fees the Home Office keeps from your sales in the selected dates." status="Royalty & fees" value={formatMoney(stats.retained)} />
                <Kpi dotColumn={colors.purple} info="What the Home Office paid you in the selected dates, after royalty and fees." status={`Paid to you · ${stats.payoutCount}`} value={formatMoney(stats.paidOut)} />
                <Kpi dotColumn={colors.yellow} info="Bills made out to you that haven't been paid yet, as of today." status={`Waiting to be paid · ${stats.waitingCount}`} value={formatMoney(stats.waiting)} />
                <Kpi dotColumn={colors.ink400} info="Customers you invoiced in the selected dates." status="Customers" value={String(stats.customers)} />
                <Kpi dotColumn={colors.ink400} info="Your average invoice in the selected dates." status="Average invoice" value={formatMoney(stats.avgInvoice)} />
                <Kpi dotColumn={colors.ink400} info="How often payouts reach you: the average gap between payout days in the selected dates." status="Payout frequency" value={stats.every === null ? '—' : stats.every <= 1 ? 'Daily' : `Every ${plural(stats.every, 'day')}`} />
                <Kpi dotColumn={colors.ink400} info="Average time from the invoice date to the day you were paid for it." status="Time to payout" value={stats.lag === null ? '—' : plural(stats.lag, 'day')} />
              </Box>
              <Box sx={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
                <SheetTable
                    rows={lines}
                    rowKey={(r) => r.key}
                    pinned={pinned}
                    columns={columns}
                    noun={['line', 'lines']}
                    exportName={`${franchise.name}-transaction-report.csv`}
                    customizeAs="drawer"
                    onRowClick={(r) => openInvoicePanel(r.inv.id)}
                    isActive={(r) => r.inv.id === openInvoiceId || r.bills.some((b) => b.id === openBillId)}
                    groupStart={(r) => r.first}
                    continues={(r) => !r.first}
                    filters={
                      <>
                        <SheetSearch value={search} onChange={setSearch} placeholder="Search number, customer, item or amount" />
                        <PlainFilter
                          ariaLabel="A/R paid"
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
                      </>
                    }
                    emptyText={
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
                      )
                    }
                  />
              </Box>
            </Box>
          )}
        </WorkspaceBody>
      </WorkspaceShell>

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
      />

      {/* View only: no Approve, Edit or Delete. */}
      <BillReviewDrawer
        bill={openBill}
        displayId={openBill ? qboBillNumber(openBill) : ''}
        franchise={franchise}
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
    </AppShell>
  );
}
