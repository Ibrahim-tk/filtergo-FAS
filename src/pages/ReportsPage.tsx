import { useMemo, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import { IconFileTypePdf, IconFileTypeXls } from '@tabler/icons-react';
import SearchOffRounded from '@mui/icons-material/SearchOffRounded';
import StorefrontOutlined from '@mui/icons-material/StorefrontOutlined';
import { AppShell } from '../components/layout/AppShell';
import { reportRow, type ReportRow } from '../utils/franchiseReport';
import { formatDate, formatMoney, round2 } from '../utils/payable';
import { Kpi, StatStrip } from '../components/fas/FranchiseDetailHeader';
import { useNavigate } from 'react-router-dom';
import { WorkspaceBody, WorkspaceHeader, WorkspaceShell } from '../components/ui/WorkspaceShell';
import { SheetTable, type SheetColumn, type SheetExport } from '../components/fas/SheetTable';
import { PlainFilter, SheetSearch } from '../components/fas/SheetFilters';
import { SheetEmpty } from '../components/fas/SheetEmpty';
import { PeriodNavigator } from '../components/fas/PeriodNavigator';
import { outlineButtonE } from '../components/fas/buttonStyles';
import { useFas } from '../state/fasStore';
import { useToast } from '../components/ui/Toast';
import type { DateRange } from '../utils/period';
import { exportPdf, exportXlsx } from '../utils/reportExport';
import { colors } from '../theme/tokens';

type Row = ReportRow;

export default function ReportsPage() {
  const { franchises, companies, bills, invoices } = useFas();
  const navigate = useNavigate();
  const notify = useToast();
  // The FAS date control: All, Today, This month or a picked range (null = all dates).
  const [range, setRange] = useState<DateRange | null>(null);
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [activityFilter, setActivityFilter] = useState('');
  const [exportAnchor, setExportAnchor] = useState<HTMLElement | null>(null);
  const exportRef = useRef<(() => SheetExport) | null>(null);

  const periodBills = useMemo(() => bills.filter((b) => !range || (b.billDate >= range.from && b.billDate <= range.to)), [bills, range]);

  const periodInvoices = useMemo(() => invoices.filter((i) => !range || (i.invoiceDate >= range.from && i.invoiceDate <= range.to)), [invoices, range]);

  const allRows = useMemo<Row[]>(
    () => franchises.map((fr) => reportRow(fr, periodBills, companies, { periodInvoices, allBills: bills })),
    [franchises, companies, periodBills, periodInvoices, bills],
  );

  // Filters and search drive the table.
  const q = search.trim().toLowerCase();
  const rows = useMemo(
    () =>
      allRows.filter(
        (r) =>
          (!q || `${r.franchise} ${r.vendor}`.toLowerCase().includes(q)) &&
          (!stateFilter || r.state === stateFilter) &&
          (!activityFilter || (activityFilter === 'active' ? r.bills > 0 : r.bills === 0)),
      ),
    [allRows, q, stateFilter, activityFilter],
  );

  // Stats: the bills of the franchises in the table, in the period. Invoice amount, less royalty (and any fees), is
  // what the franchises are paid.
  const stats = useMemo(() => {
    const shown = new Set(rows.map((r) => r.id));
    const t = { gross: 0, royalty: 0, payout: 0 };
    for (const b of periodBills) {
      if (!shown.has(b.franchiseId)) continue;
      t.gross += b.gross;
      t.royalty += b.royalty;
      t.payout += b.amount;
    }
    return { gross: round2(t.gross), royalty: round2(t.royalty), payout: round2(t.payout) };
  }, [rows, periodBills]);

  const states = Array.from(new Set(allRows.map((r) => r.state))).sort();
  const clearFilters = () => {
    setStateFilter('');
    setActivityFilter('');
  };

  const pinned: SheetColumn<Row>[] = [{ id: 'franchise', label: 'Franchise', strong: true, value: (r) => r.franchise }];
  // Activity overview: counts, rates and dates per franchise (the money lives on each franchise's page).
  const columns: SheetColumn<Row>[] = [
    { id: 'vendor', label: 'Vendor', fixedWidth: 260, value: (r) => r.vendor },
    { id: 'customers', label: 'Customers', info: 'Customers of the franchise', value: (r) => r.companies.toLocaleString('en-US') },
    { id: 'invoices', label: 'Invoices', info: 'Invoices synced in the period', value: (r) => r.invoices.toLocaleString('en-US') },
    { id: 'unbilled', label: 'Unbilled invoices', info: 'Paid invoices waiting for a bill', value: (r) => r.unbilled.toLocaleString('en-US') },
    { id: 'bills', label: 'Bills', info: 'Bills created in the period', value: (r) => r.bills.toLocaleString('en-US') },
    { id: 'pending', label: 'Pending approval', info: 'Bills waiting on Home Office approval', value: (r) => r.pendingApproval.toLocaleString('en-US') },
    { id: 'royaltyRate', label: 'Royalty rate', value: (r) => (r.royaltyPct === undefined ? '' : `${r.royaltyPct}%`) },
    { id: 'lastBill', label: 'Last bill date', value: (r) => (r.lastBillDate ? formatDate(r.lastBillDate) : '') },
  ];

  const runExport = (kind: 'xlsx' | 'pdf') => {
    setExportAnchor(null);
    const t = exportRef.current?.();
    if (!t) return;
    const table = { ...t, title: 'Franchise report', subtitle: range ? `${range.from} to ${range.to}` : 'All dates' };
    if (kind === 'pdf') exportPdf(table);
    else exportXlsx('Franchise report.xlsx', table).catch(() => notify('Couldn’t create the Excel file'));
  };

  return (
    <AppShell crumbs={[{ label: 'Reports' }]}>
      <WorkspaceShell>
        <WorkspaceHeader
          gutter={4}
          title="Reports"
          actions={
            <>
              <PeriodNavigator onChange={setRange} />
              <Button
                variant="outlined"
                startIcon={<FileDownloadOutlined />}
                endIcon={<KeyboardArrowDownRounded />}
                aria-haspopup="menu"
                aria-expanded={!!exportAnchor}
                onClick={(e) => setExportAnchor(e.currentTarget)}
                sx={outlineButtonE}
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
                <MenuItem onClick={() => runExport('xlsx')}>
                  <ListItemIcon><IconFileTypeXls size={20} stroke={1.5} color={colors.ink700} /></ListItemIcon>
                  <ListItemText>Excel (.xlsx)</ListItemText>
                </MenuItem>
                <MenuItem onClick={() => runExport('pdf')}>
                  <ListItemIcon><IconFileTypePdf size={20} stroke={1.5} color={colors.ink700} /></ListItemIcon>
                  <ListItemText>PDF</ListItemText>
                </MenuItem>
              </Menu>
            </>
          }
        />

        <WorkspaceBody scroll={false}>
          <StatStrip>
            {[
              <Kpi key="gross" dotColumn={colors.blue} status="Invoice amount" info="Total amount of billed invoices" value={formatMoney(stats.gross)} />,
              <Kpi key="royalty" dotColumn={colors.purple} status="Royalty collected" info="Total royalty kept by Home Office" value={formatMoney(stats.royalty)} />,
              <Kpi key="payout" dotColumn={colors.green} status="Franchise payout" info="Total amount paid out to franchises" value={formatMoney(stats.payout)} valueColor={colors.greenText} />,
            ]}
          </StatStrip>
          {/* The FAS sheet: search and filters, Customize, then the table. */}
          <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <SheetTable
              rows={rows}
              rowKey={(r) => r.id}
              pinned={pinned}
              columns={columns}
              noun={['franchise', 'franchises']}
              exportName="report.csv"
              hideExport
              hideTotal
              exportRef={exportRef}
              customizeAs="drawer"
              onRowClick={(r) => navigate(`/reports/${r.id}`, { state: { range } })}
              filters={
                <>
                  <SheetSearch placeholder="Search franchise or vendor" value={search} onChange={setSearch} />
                  <PlainFilter
                    ariaLabel="State"
                    value={stateFilter}
                    onChange={setStateFilter}
                    options={[{ value: '', label: 'All states', count: allRows.length }, ...states.map((st) => ({ value: st, label: st, count: allRows.filter((r) => r.state === st).length }))]}
                  />
                  <PlainFilter
                    ariaLabel="Activity"
                    value={activityFilter}
                    onChange={setActivityFilter}
                    options={[
                      { value: '', label: 'All activity', count: allRows.length },
                      { value: 'active', label: 'With bills', count: allRows.filter((r) => r.bills > 0).length },
                      { value: 'inactive', label: 'No bills', count: allRows.filter((r) => r.bills === 0).length },
                    ]}
                  />
                </>
              }
              emptyText={
                q ? (
                  <SheetEmpty
                    icon={<SearchOffRounded />}
                    title={`No results for "${search.trim()}"`}
                    description="Check the franchise or vendor name and try again."
                    action={{ label: 'Clear search', onClick: () => setSearch('') }}
                  />
                ) : (
                  <SheetEmpty
                    icon={<StorefrontOutlined />}
                    title="No franchises match these filters"
                    description="Try a different filter, or clear them to see every franchise."
                    action={{ label: 'Clear filters', onClick: clearFilters }}
                  />
                )
              }
            />
          </Box>
        </WorkspaceBody>
      </WorkspaceShell>

    </AppShell>
  );
}
