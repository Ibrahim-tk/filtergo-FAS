import { useMemo, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import TableChartOutlined from '@mui/icons-material/TableChartOutlined';
import PictureAsPdfOutlined from '@mui/icons-material/PictureAsPdfOutlined';
import SearchOffRounded from '@mui/icons-material/SearchOffRounded';
import StorefrontOutlined from '@mui/icons-material/StorefrontOutlined';
import { AppShell } from '../components/layout/AppShell';
import { StatusChip } from '../components/ui/StatusChip';
import { HEALTH_TONE, reportRow, type Health, type ReportRow } from '../utils/franchiseReport';
import { useNavigate } from 'react-router-dom';
import { WorkspaceBody, WorkspaceHeader, WorkspaceShell } from '../components/ui/WorkspaceShell';
import { Kpi, StatStrip } from '../components/fas/FranchiseDetailHeader';
import { SheetTable, type SheetColumn, type SheetExport } from '../components/fas/SheetTable';
import { PlainFilter, SheetSearch } from '../components/fas/SheetFilters';
import { SheetEmpty } from '../components/fas/SheetEmpty';
import { PeriodNavigator } from '../components/fas/PeriodNavigator';
import { outlineButtonE } from '../components/fas/buttonStyles';
import { useFas } from '../state/fasStore';
import { useToast } from '../components/ui/Toast';
import type { DateRange } from '../utils/period';
import { formatMoney } from '../utils/payable';
import { exportPdf, exportXlsx } from '../utils/reportExport';
import { colors } from '../theme/tokens';

type Row = ReportRow;

export default function ReportsPage() {
  const { franchises, companies, bills } = useFas();
  const navigate = useNavigate();
  const notify = useToast();
  // The FAS date control: All, Today, This month or a picked range (null = all dates).
  const [range, setRange] = useState<DateRange | null>(null);
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [healthFilter, setHealthFilter] = useState('');
  const [activityFilter, setActivityFilter] = useState('');
  const [exportAnchor, setExportAnchor] = useState<HTMLElement | null>(null);
  const exportRef = useRef<(() => SheetExport) | null>(null);

  const periodBills = useMemo(() => bills.filter((b) => !range || (b.billDate >= range.from && b.billDate <= range.to)), [bills, range]);

  const allRows = useMemo<Row[]>(
    () =>
      franchises.map((fr) => reportRow(fr, periodBills, companies)),
    [franchises, companies, periodBills],
  );

  // Filters and search drive both the table and the stats above it.
  const q = search.trim().toLowerCase();
  const rows = useMemo(
    () =>
      allRows.filter(
        (r) =>
          (!q || `${r.franchise} ${r.vendor}`.toLowerCase().includes(q)) &&
          (!stateFilter || r.state === stateFilter) &&
          (!healthFilter || r.health === healthFilter) &&
          (!activityFilter || (activityFilter === 'active' ? r.bills > 0 : r.bills === 0)),
      ),
    [allRows, q, stateFilter, healthFilter, activityFilter],
  );

  const totals = rows.reduce(
    (t, r) => ({ billed: t.billed + r.billed, royalty: t.royalty + r.royalty, paid: t.paid + r.paid, outstanding: t.outstanding + r.outstanding }),
    { billed: 0, royalty: 0, paid: 0, outstanding: 0 },
  );

  const states = Array.from(new Set(allRows.map((r) => r.state))).sort();
  const healths: Health[] = ['Healthy', 'In progress', 'At risk', 'No activity'];
  const clearFilters = () => {
    setStateFilter('');
    setHealthFilter('');
    setActivityFilter('');
  };

  const pinned: SheetColumn<Row>[] = [{ id: 'franchise', label: 'Franchise', strong: true, value: (r) => r.franchise }];
  const columns: SheetColumn<Row>[] = [
    { id: 'vendor', label: 'Vendor', fixedWidth: 260, value: (r) => r.vendor },
    { id: 'companies', label: 'Companies', value: (r) => r.companies },
    { id: 'bills', label: 'Bills', value: (r) => r.bills },
    { id: 'billed', label: 'Total amount', money: true, strong: true, value: (r) => r.billed },
    { id: 'royalty', label: 'Royalty', money: true, value: (r) => r.royalty },
    { id: 'paid', label: 'Payouts', money: true, value: (r) => r.paid },
    { id: 'outstanding', label: 'Outstanding', money: true, value: (r) => r.outstanding },
    { id: 'health', label: 'Health', value: (r) => r.health, render: (r) => <StatusChip tone={HEALTH_TONE[r.health]} label={r.health} /> },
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
                  <ListItemIcon><TableChartOutlined sx={{ fontSize: 18, color: colors.ink600 }} /></ListItemIcon>
                  <ListItemText>Excel (.xlsx)</ListItemText>
                </MenuItem>
                <MenuItem onClick={() => runExport('pdf')}>
                  <ListItemIcon><PictureAsPdfOutlined sx={{ fontSize: 18, color: colors.ink600 }} /></ListItemIcon>
                  <ListItemText>PDF</ListItemText>
                </MenuItem>
              </Menu>
            </>
          }
        />

        <WorkspaceBody scroll={false}>
          {/* The FAS stat strip. */}
          <StatStrip>
            {[
              <Kpi key="billed" dotColumn={colors.green} info="Gross amount billed" status="Total amount" value={formatMoney(totals.billed)} />,
              <Kpi key="royalty" dotColumn={colors.purple} info="Royalty recognized" status="Royalty" value={formatMoney(totals.royalty)} />,
              <Kpi key="paid" dotColumn={colors.green} info="Amount disbursed to franchises" status="Payouts" value={formatMoney(totals.paid)} valueColor={colors.greenText} />,
              <Kpi key="outstanding" dotColumn={colors.red} info="Amount pending disbursement" status="Outstanding" value={formatMoney(totals.outstanding)} valueColor={totals.outstanding ? colors.red : undefined} />,
            ]}
          </StatStrip>

          {/* The FAS sheet: search and filters, Customize, then the table. */}
          <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', px: 4 }}>
            <SheetTable
              rows={rows}
              rowKey={(r) => r.id}
              pinned={pinned}
              columns={columns}
              noun={['franchise', 'franchises']}
              exportName="report.csv"
              hideExport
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
                    ariaLabel="Health"
                    value={healthFilter}
                    onChange={setHealthFilter}
                    options={[{ value: '', label: 'All health', count: allRows.length }, ...healths.map((h) => ({ value: h as string, label: h, count: allRows.filter((r) => r.health === h).length }))]}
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
