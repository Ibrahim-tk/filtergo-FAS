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
import { WorkspaceBody, WorkspaceHeader, WorkspaceShell } from '../components/ui/WorkspaceShell';
import { SheetTable, type SheetColumn } from '../components/fas/SheetTable';
import { SheetSearch } from '../components/fas/SheetFilters';
import { SheetEmpty } from '../components/fas/SheetEmpty';
import { useFas } from '../state/fasStore';
import type { DateRange } from '../utils/period';
import { lineItemTotal } from '../utils/payable';
import { HEALTH_TONE, reportRow } from '../utils/franchiseReport';
import { colors } from '../theme/tokens';

type Line = {
  key: string;
  num: string;
  date: string;
  company: string;
  description: string;
  amount: number;
  balance: number;
};

/** MM/DD/YY, the app's date format. */
function usDate(iso: string) {
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${m}/${d}/${y.slice(-2)}` : iso;
}

/** A franchise's report: its figures for the period, then its paid invoice lines. */
export default function FranchiseReportDetailPage() {
  const { franchiseId } = useParams();
  const navigate = useNavigate();
  const range = (useLocation().state as { range?: DateRange | null } | null)?.range ?? null;
  const { franchises, companies, bills, invoices, companyName } = useFas();
  const [search, setSearch] = useState('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [listSearch, setListSearch] = useState('');

  const franchise = franchises.find((f) => f.id === franchiseId);
  const inRange = (d: string) => !range || (d >= range.from && d <= range.to);

  const row = useMemo(
    () => (franchise ? reportRow(franchise, bills.filter((b) => inRange(b.billDate)), companies) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [franchise, bills, companies, range],
  );

  // One row per paid invoice line, oldest first, with a running balance.
  const lines = useMemo<Line[]>(() => {
    const paid = invoices
      .filter((i) => i.franchiseId === franchiseId && i.paidStatus === 'paid' && inRange(i.invoiceDate))
      .sort((a, b) => a.invoiceDate.localeCompare(b.invoiceDate) || a.number.localeCompare(b.number));
    let balance = 0;
    return paid.flatMap((inv) =>
      inv.lineItems.map((li) => {
        const amount = lineItemTotal(li);
        balance += amount;
        return {
          key: `${inv.id}:${li.id}`,
          num: inv.number,
          date: inv.invoiceDate,
          company: companyName(inv.companyId),
          description: li.description,
          amount,
          balance: Math.round(balance * 100) / 100,
        };
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoices, franchiseId, companyName, range]);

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
    navigate(`/reports/${id}`, { replace: true, state: { range } });
  };

  const q = search.trim().toLowerCase();
  const shown = useMemo(() => {
    const hit = q ? lines.filter((l) => `${l.num} ${l.company} ${l.description}`.toLowerCase().includes(q)) : lines;
    return sortDir === 'asc' ? hit : [...hit].reverse();
  }, [lines, q, sortDir]);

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

  const pinned: SheetColumn<Line>[] = [{ id: 'num', label: 'Num', value: (l) => l.num }];
  const columns: SheetColumn<Line>[] = [
    {
      id: 'date',
      label: 'Transaction date',
      value: (l) => usDate(l.date),
      sortDir,
      onSort: () => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc')),
    },
    { id: 'company', label: 'Company name', strong: true, value: (l) => l.company },
    { id: 'description', label: 'Description', value: (l) => l.description },
    { id: 'amount', label: 'Amount', money: true, value: (l) => l.amount },
    { id: 'balance', label: 'Balance', money: true, noTotal: true, strong: true, value: (l) => l.balance },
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
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Typography sx={{ fontSize: 14, fontWeight: 600, color: on ? colors.paper : colors.ink }}>{r.franchise}</Typography>
                    <StatusChip tone={HEALTH_TONE[r.health]} label={r.health} />
                  </Box>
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
          <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2 }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: 20, fontWeight: 600, lineHeight: 1.3, letterSpacing: '-0.01em' }}>{franchise.name}</Typography>
              <Typography sx={{ fontSize: 13, color: colors.ink600, mt: 0.5 }}>
                {[row.vendor, franchise.territory].filter(Boolean).join(' • ')}
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 0.5, flexShrink: 0 }}>
              <Typography sx={{ fontSize: 12, color: colors.ink600 }}>Status</Typography>
              <StatusChip tone={HEALTH_TONE[row.health]} label={row.health} />
            </Box>
          </Box>
        </Box>

        <WorkspaceBody scroll={false}>

          <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', px: 4, pt: 1 }}>
            <SheetTable
              rows={shown}
              rowKey={(l) => l.key}
              pinned={pinned}
              columns={columns}
              noun={['line', 'lines']}
              exportName={`${franchise.name} report.csv`}
              customizeAs="drawer"
              filters={<SheetSearch placeholder="Search invoice, company or description" value={search} onChange={setSearch} />}
              emptyText={
                q ? (
                  <SheetEmpty
                    icon={<SearchOffRounded />}
                    title={`No results for "${search.trim()}"`}
                    description="Check the invoice number, company or description and try again."
                    action={{ label: 'Clear search', onClick: () => setSearch('') }}
                  />
                ) : (
                  <SheetEmpty icon={<ReceiptLongOutlined />} title="No paid invoices" description="No invoices were paid in this period." />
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
