import { useMemo, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import CloseRounded from '@mui/icons-material/CloseRounded';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import TableChartOutlined from '@mui/icons-material/TableChartOutlined';
import PictureAsPdfOutlined from '@mui/icons-material/PictureAsPdfOutlined';
import SearchOffRounded from '@mui/icons-material/SearchOffRounded';
import StorefrontOutlined from '@mui/icons-material/StorefrontOutlined';
import { AppShell } from '../components/layout/AppShell';
import { StatusChip, type StatusTone } from '../components/ui/StatusChip';
import { WorkspaceBody, WorkspaceHeader, WorkspaceShell } from '../components/ui/WorkspaceShell';
import { Kpi, StatStrip } from '../components/fas/FranchiseDetailHeader';
import { SheetTable, type SheetColumn, type SheetExport } from '../components/fas/SheetTable';
import { PlainFilter, SheetSearch } from '../components/fas/SheetFilters';
import { SheetEmpty } from '../components/fas/SheetEmpty';
import { PeriodNavigator } from '../components/fas/PeriodNavigator';
import { outlineButtonE } from '../components/fas/buttonStyles';
import { FranchiseTransactionReport } from '../components/fas/FranchiseTransactionReport';
import { useFas } from '../state/fasStore';
import { useToast } from '../components/ui/Toast';
import type { DateRange } from '../utils/period';
import { formatMoney } from '../utils/payable';
import { exportPdf, exportXlsx } from '../utils/reportExport';
import { colors } from '../theme/tokens';

type Health = 'Healthy' | 'In progress' | 'At risk' | 'No activity';

type Row = {
  id: string;
  franchise: string;
  territory: string;
  state: string;
  companies: number;
  bills: number;
  billed: number;
  royalty: number;
  paid: number;
  outstanding: number;
  /** Bills paid out to the franchise. */
  paidCount: number;
  health: Health;
};

const HEALTH_TONE: Record<Health, StatusTone> = {
  Healthy: 'success',
  'In progress': 'info',
  'At risk': 'error',
  'No activity': 'neutral',
};

function stateOf(territory: string) {
  const i = territory.lastIndexOf(',');
  return i === -1 ? 'Other' : territory.slice(i + 1).trim();
}

export default function ReportsPage() {
  const { franchises, companies, bills, invoices, companyName } = useFas();
  const notify = useToast();
  const [openFranchiseId, setOpenFranchiseId] = useState<string | null>(null);
  // The FAS date control: All, Today, This month or a picked range (null = all dates).
  const [range, setRange] = useState<DateRange | null>(null);
  const inRange = (d: string) => !range || (d >= range.from && d <= range.to);
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [healthFilter, setHealthFilter] = useState('');
  const [activityFilter, setActivityFilter] = useState('');
  const [exportAnchor, setExportAnchor] = useState<HTMLElement | null>(null);
  const exportRef = useRef<(() => SheetExport) | null>(null);

  const periodBills = useMemo(() => bills.filter((b) => !range || (b.billDate >= range.from && b.billDate <= range.to)), [bills, range]);

  const allRows = useMemo<Row[]>(
    () =>
      franchises.map((fr) => {
        const frBills = periodBills.filter((b) => b.franchiseId === fr.id);
        const synced = frBills.filter((b) => b.status === 'synced');
        const pending = frBills.filter((b) => b.status === 'pending').length;
        const failed = frBills.filter((b) => b.status === 'failed').length;
        const health: Health = failed > 0 ? 'At risk' : pending > 0 ? 'In progress' : synced.length > 0 ? 'Healthy' : 'No activity';
        return {
          id: fr.id,
          franchise: fr.name,
          territory: fr.territory,
          state: stateOf(fr.territory),
          companies: companies.filter((c) => c.franchiseId === fr.id).length,
          bills: frBills.length,
          billed: frBills.reduce((t, b) => t + b.gross, 0),
          royalty: frBills.reduce((t, b) => t + b.royalty, 0),
          // Paid and outstanding follow payment to the franchise (paidOn), as on the FAS page.
          paid: frBills.filter((b) => b.paidOn).reduce((t, b) => t + b.amount, 0),
          outstanding: frBills.filter((b) => !b.paidOn).reduce((t, b) => t + b.amount, 0),
          paidCount: frBills.filter((b) => b.paidOn).length,
          health,
        };
      }),
    [franchises, companies, periodBills],
  );

  // Filters and search drive both the table and the stats above it.
  const q = search.trim().toLowerCase();
  const rows = useMemo(
    () =>
      allRows.filter(
        (r) =>
          (!q || `${r.franchise} ${r.territory}`.toLowerCase().includes(q)) &&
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
    { id: 'territory', label: 'Territory', value: (r) => r.territory },
    { id: 'companies', label: 'Companies', value: (r) => r.companies },
    { id: 'bills', label: 'Bills', value: (r) => r.bills },
    { id: 'billed', label: 'Total billed', money: true, strong: true, value: (r) => r.billed },
    { id: 'royalty', label: 'Royalty collected', money: true, value: (r) => r.royalty },
    { id: 'paid', label: 'Bills paid', money: true, value: (r) => r.paid },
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

  const openFranchise = franchises.find((f) => f.id === openFranchiseId);
  const openRow = allRows.find((r) => r.id === openFranchiseId);
  const openPaidInvoices = useMemo(
    () => invoices.filter((i) => i.franchiseId === openFranchiseId && i.paidStatus === 'paid' && inRange(i.invoiceDate)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [invoices, openFranchiseId, range],
  );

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
              <Kpi key="billed" dotColumn={colors.green} info="Gross amount billed" status="Total billed" value={formatMoney(totals.billed)} />,
              <Kpi key="royalty" dotColumn={colors.purple} info="Royalty recognized" status="Royalty collected" value={formatMoney(totals.royalty)} />,
              <Kpi key="paid" dotColumn={colors.green} info="Amount disbursed to franchises" status="Bills paid" value={formatMoney(totals.paid)} valueColor={colors.greenText} />,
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
              onRowClick={(r) => setOpenFranchiseId(r.id)}
              isActive={(r) => r.id === openFranchiseId}
              filters={
                <>
                  <SheetSearch placeholder="Search franchise or territory" value={search} onChange={setSearch} />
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
                    description="Check the franchise name or territory and try again."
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

      <Drawer
        anchor="right"
        open={!!openFranchise}
        onClose={() => setOpenFranchiseId(null)}
        slotProps={{ backdrop: { sx: { backgroundColor: 'rgba(38, 37, 39, 0.28)' } } }}
        PaperProps={{
          sx: { width: { xs: '100%', md: '60vw' }, maxWidth: '100%', boxShadow: '-8px 0 24px rgba(16, 24, 40, 0.08)' },
        }}
      >
        {openFranchise && openRow && (
          <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
            <Box
              sx={{
                px: 2.5,
                py: 2,
                borderBottom: `1px solid ${colors.line}`,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: 2,
                flexShrink: 0,
              }}
            >
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>{openFranchise.name}</Typography>
                <Typography sx={{ fontSize: 13, color: colors.ink600, mt: 0.5 }}>{openFranchise.territory}</Typography>
              </Box>
              <Tooltip title="Close">
                <IconButton
                  onClick={() => setOpenFranchiseId(null)}
                  aria-label="Close"
                  size="small"
                  sx={{ width: 32, height: 32, border: `1px solid ${colors.line}`, borderRadius: '6px' }}
                >
                  <CloseRounded fontSize="small" />
                </IconButton>
              </Tooltip>
            </Box>

            <Box sx={{ flexShrink: 0, px: 1, bgcolor: colors.surfaceAlt, borderBottom: `1px solid ${colors.line}` }}>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                  '& > *': { borderLeft: `1px solid ${colors.line}`, py: 1.75, px: 1.5 },
                  '& > :first-of-type': { borderLeft: 'none' },
                }}
              >
                <Kpi status="Total billed" value={formatMoney(openRow.billed)} caption={`${openRow.bills} bills`} />
                <Kpi status="Royalty collected" value={formatMoney(openRow.royalty)} caption="royalty" />
                <Kpi status="Bills paid" value={formatMoney(openRow.paid)} caption={`${openRow.paidCount}/${openRow.bills} bills paid`} />
                <Kpi status="Outstanding" value={formatMoney(openRow.outstanding)} caption="unpaid bills" />
              </Box>
            </Box>

            <Box sx={{ flex: 1, minHeight: 0 }}>
              <FranchiseTransactionReport
                fill
                title="Paid invoices"
                hideFranchiseColumn
                emphasizeTotal
                franchise={openFranchise}
                invoices={openPaidInvoices}
                companyName={companyName}
              />
            </Box>
          </Box>
        )}
      </Drawer>
    </AppShell>
  );
}
