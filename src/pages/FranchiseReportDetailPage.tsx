import { useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import ButtonBase from '@mui/material/ButtonBase';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import SearchOffRounded from '@mui/icons-material/SearchOffRounded';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import { AppShell } from '../components/layout/AppShell';
import { StatusChip } from '../components/ui/StatusChip';
import { PeriodNavigator } from '../components/fas/PeriodNavigator';
import { WorkspaceBody, WorkspaceHeader, WorkspaceShell } from '../components/ui/WorkspaceShell';
import { SheetTable, type SheetColumn } from '../components/fas/SheetTable';
import { PlainFilter, SheetSearch } from '../components/fas/SheetFilters';
import { SheetEmpty } from '../components/fas/SheetEmpty';
import { useFas } from '../state/fasStore';
import type { DateRange } from '../utils/period';
import { computePayable, formatDate, invoiceGross, round2 } from '../utils/payable';
import { invoiceNumberQbo } from '../utils/ledger';
import { qboBillNumber } from '../utils/qboBill';
import { billInvoiceIds } from '../utils/bills';
import { PAYOUT_META_E, rateColE } from '../components/fas/sheetFormat';
import type { Bill, Invoice } from '../types/fas';
import { reportRow } from '../utils/franchiseReport';
import { colors } from '../theme/tokens';

/** One row per invoice, as in the franchise owner's layout A table. */
type Line = {
  key: string;
  inv: Invoice;
  customer: string;
  bills: Bill[];
  billState: 'paid' | 'unpaid' | 'unbilled';
  gross: number;
  royalty: number;
  payout: number;
  balance: number;
};

/** A franchise's report: its figures for the period, then its paid invoice lines. */
export default function FranchiseReportDetailPage() {
  const { franchiseId } = useParams();
  const navigate = useNavigate();
  // Dates: start on the range picked on Reports, then the header's own date control.
  const initialRange = (useLocation().state as { range?: DateRange | null } | null)?.range ?? null;
  const [range, setRange] = useState<DateRange | null>(initialRange);
  const { franchises, companies, bills, invoices, companyName } = useFas();
  const [search, setSearch] = useState('');
  // The franchise owner's filters: customer payment (A/R) and Home Office bill payment (A/P).
  const [paid, setPaid] = useState<'' | 'paid' | 'unpaid'>('');
  const [billFilter, setBillFilter] = useState<'' | 'paid' | 'unpaid'>('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [listSearch, setListSearch] = useState('');

  const franchise = franchises.find((f) => f.id === franchiseId);
  const inRange = (d: string) => !range || (d >= range.from && d <= range.to);

  const row = useMemo(
    () => (franchise ? reportRow(franchise, bills.filter((b) => inRange(b.billDate)), companies) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [franchise, bills, companies, range],
  );

  // One row per invoice, oldest first, with its bill and a running balance (the franchise owner's layout A).
  const lines = useMemo<Line[]>(() => {
    const own = invoices
      .filter((i) => i.franchiseId === franchiseId && inRange(i.invoiceDate))
      .sort((a, b) => a.invoiceDate.localeCompare(b.invoiceDate) || a.number.localeCompare(b.number));
    const byInvoice = new Map<string, Bill[]>();
    for (const b of [...bills].filter((b) => b.franchiseId === franchiseId).sort((x, y) => x.billDate.localeCompare(y.billDate) || x.id.localeCompare(y.id)))
      for (const id of billInvoiceIds(b)) byInvoice.set(id, [...(byInvoice.get(id) ?? []), b]);
    let balance = 0;
    return own.map((inv) => {
      const gross = round2(invoiceGross(inv));
      balance = round2(balance + gross);
      const split = computePayable(gross, inv.royaltyPct, inv.feePct, inv.serviceFeePct ?? 0);
      const covering = byInvoice.get(inv.id) ?? [];
      return {
        key: inv.id,
        inv,
        customer: companyName(inv.companyId),
        bills: covering,
        billState: !covering.length ? 'unbilled' : covering.every((b) => b.paidOn) ? 'paid' : 'unpaid',
        gross,
        royalty: split.royalty,
        payout: split.payable,
        balance,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoices, bills, franchiseId, companyName, range]);

  // Left column: every franchise, to switch reports without going back.
  const listRows = useMemo(() => {
    const periodBills = bills.filter((b) => inRange(b.billDate));
    const lq = listSearch.trim().toLowerCase();
    return franchises
      .map((f) => reportRow(f, periodBills, companies))
      .filter((r) => !lq || `${r.franchise} ${r.vendor}`.toLowerCase().includes(lq));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [franchises, bills, companies, range, listSearch]);
  const openFranchise = (id: string) => {
    setSearch('');
    setPaid('');
    setBillFilter('');
    navigate(`/reports/${id}`, { replace: true, state: { range } });
  };

  // The bills filter counts bills (one bill can cover several invoices), in the period.
  const periodBillList = bills.filter((b) => b.franchiseId === franchiseId && inRange(b.billDate));
  const q = search.trim().toLowerCase();
  const shown = useMemo(() => {
    const hit = lines.filter(
      (l) =>
        (!paid || (paid === 'paid') === (l.inv.paidStatus === 'paid')) &&
        (!billFilter || l.billState === billFilter) &&
        (!q || `${l.inv.number} ${invoiceNumberQbo(l.inv.number)} ${l.bills.map(qboBillNumber).join(' ')} ${l.customer}`.toLowerCase().includes(q)),
    );
    return sortDir === 'asc' ? hit : [...hit].reverse();
  }, [lines, q, sortDir, paid, billFilter]);

  const crumbs = [{ label: 'Reports', onClick: () => navigate('/reports') }];

  if (!franchise || !row) {
    return (
      <AppShell crumbs={crumbs}>
        <WorkspaceShell>
          <WorkspaceHeader gutter={4} title="Franchise not found" />
        </WorkspaceShell>
      </AppShell>
    );
  }

  const rates = [...new Set(lines.map((l) => l.inv.royaltyPct ?? 0))];
  // The franchise owner's layout A columns: invoice, customer and payment, the bill and its status, then the money.
  const pinned: SheetColumn<Line>[] = [{ id: 'invoice', label: 'Invoice #', strong: true, value: (l) => invoiceNumberQbo(l.inv.number) }];
  const columns: SheetColumn<Line>[] = [
    { id: 'customer', label: 'Customer', value: (l) => l.customer },
    {
      id: 'invoiceDate',
      label: 'Invoice date',
      value: (l) => formatDate(l.inv.invoiceDate),
      sortDir,
      onSort: () => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc')),
    },
    {
      id: 'payment',
      label: 'Invoice status',
      value: (l) => (l.inv.paidStatus === 'paid' ? 'Paid' : 'Unpaid'),
      render: (l) => (l.inv.paidStatus === 'paid' ? <StatusChip tone="success" label="Paid" /> : <StatusChip tone="yellow" label="Unpaid" />),
    },
    { id: 'bill', label: 'Bill #', value: (l) => (l.bills.length ? l.bills.map(qboBillNumber).join(', ') : 'Unbilled') },
    { id: 'billDate', label: 'Bill date', value: (l) => (l.bills.length ? [...new Set(l.bills.map((b) => formatDate(b.billDate)))].join(', ') : '') },
    {
      id: 'billing',
      label: 'Bill status',
      value: (l) => (l.billState === 'unbilled' ? '' : PAYOUT_META_E[l.billState].label),
      render: (l) => (l.billState === 'unbilled' ? '—' : <StatusChip tone={PAYOUT_META_E[l.billState].tone} label={PAYOUT_META_E[l.billState].label} />),
    },
    { id: 'amount', label: 'Amount', strong: true, info: 'Amount of the invoice', money: true, value: (l) => l.gross },
    { id: 'balance', label: 'Balance', info: 'Cumulative running balance', money: true, noTotal: true, value: (l) => l.balance },
    { id: 'royalty', ...rateColE('Royalty', rates), money: true, value: (l) => l.royalty },
    { id: 'payout', label: 'Franchise payout', strong: true, info: 'Amount to be paid to franchise', money: true, value: (l) => l.payout },
  ];

  return (
    <AppShell crumbs={crumbs}>
      <WorkspaceShell>
        <Box sx={{ flex: 1, minHeight: 0, display: 'flex' }}>
        <Box
          component="aside"
          aria-label="Franchises"
          sx={{ width: 268, flexShrink: 0, display: { xs: 'none', md: 'flex' }, flexDirection: 'column', borderRight: `1px solid ${colors.line}`, minHeight: 0 }}
        >
          <Box sx={{ p: 1.5, flexShrink: 0, '& > *': { width: '100%' } }}>
            <SheetSearch placeholder="Search" value={listSearch} onChange={setListSearch} />
          </Box>
          <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
            {listRows.map((r) => {
              const on = r.id === franchiseId;
              return (
                <ButtonBase
                  key={r.id}
                  onClick={() => openFranchise(r.id)}
                  aria-current={on ? 'page' : undefined}
                  sx={{
                    width: '100%',
                    display: 'block',
                    textAlign: 'left',
                    fontFamily: 'inherit',
                    px: 2,
                    py: 1.75,
                    borderBottom: `1px solid ${colors.line}`,
                    bgcolor: on ? colors.ink : 'transparent',
                    '&:hover': { bgcolor: on ? colors.ink : colors.surfaceAlt },
                  }}
                >
                  <Typography sx={{ fontSize: 14, fontWeight: 600, color: on ? colors.paper : colors.ink }}>{r.franchise}</Typography>
                  <Typography noWrap sx={{ fontSize: 13, mt: 0.25, color: on ? 'rgba(255,255,255,0.72)' : colors.ink600 }}>{r.vendor}</Typography>
                </ButtonBase>
              );
            })}
          </Box>
        </Box>
        <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        {/* Grey page header: breadcrumb, franchise name and status. */}
        <Box sx={{ flexShrink: 0, px: 4, pt: 2, pb: 2.5, bgcolor: colors.surfaceAlt, borderBottom: `1px solid ${colors.line}` }}>
          <Box component="nav" aria-label="Breadcrumb" sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 1.5 }}>
            <ButtonBase
              onClick={() => navigate('/reports')}
              disableRipple
              sx={{ fontSize: 13, fontFamily: 'inherit', color: colors.ink600, '&:hover': { color: colors.ink } }}
            >
              Reports
            </ButtonBase>
            <ChevronRightRounded sx={{ fontSize: 16, color: colors.ink600 }} />
            <Typography sx={{ fontSize: 13, color: colors.ink }}>{franchise.name}</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 2 }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: 20, fontWeight: 600, lineHeight: 1.3, letterSpacing: '-0.01em' }}>{franchise.name}</Typography>
              <Typography sx={{ fontSize: 13, color: colors.ink600, mt: 0.5 }}>
                {[row.vendor, franchise.territory].filter(Boolean).join(' • ')}
              </Typography>
            </Box>
            <Box sx={{ flexShrink: 0 }}>
              <PeriodNavigator initial={initialRange} onChange={setRange} />
            </Box>
          </Box>
        </Box>

        <WorkspaceBody scroll={false}>

          <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', pt: 1 }}>
            <SheetTable
              rows={shown}
              rowKey={(l) => l.key}
              pinned={pinned}
              columns={columns}
              noun={['invoice', 'invoices']}
              exportName={`${franchise.name} report.csv`}
              customizeAs="drawer"
              hideCustomize
              filters={
                <>
                  <SheetSearch placeholder="Search invoice, bill or customer" value={search} onChange={setSearch} />
                  <PlainFilter
                    ariaLabel="Customer payment"
                    value={paid}
                    onChange={setPaid}
                    options={[
                      { value: '' as const, label: 'All invoices', count: lines.length },
                      { value: 'paid' as const, label: 'Paid invoices', count: lines.filter((l) => l.inv.paidStatus === 'paid').length },
                      { value: 'unpaid' as const, label: 'Unpaid invoices', count: lines.filter((l) => l.inv.paidStatus !== 'paid').length },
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
                </>
              }
              emptyText={
                q ? (
                  <SheetEmpty
                    icon={<SearchOffRounded />}
                    title={`No results for "${search.trim()}"`}
                    description="Check the invoice number, bill number or customer and try again."
                    action={{ label: 'Clear search', onClick: () => setSearch('') }}
                  />
                ) : (
                  <SheetEmpty icon={<ReceiptLongOutlined />} title="No invoices" description="No invoices in this period." />
                )
              }
            />
          </Box>
        </WorkspaceBody>
        </Box>
        </Box>
      </WorkspaceShell>
    </AppShell>
  );
}
