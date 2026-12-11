import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { exportXlsx } from '../utils/reportExport';
import { PaymentsTable, paymentLines } from '../components/fas/PaymentsTable';
import type { SelectAllNotice } from '../components/fas/SheetTable';
import { reportPeriodFor } from '../utils/transactionReportCsv';
import type { SheetExport } from '../components/fas/SheetTable';
import { useSearchParams } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Divider from '@mui/material/Divider';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import FirstPageRounded from '@mui/icons-material/FirstPageRounded';
import LastPageRounded from '@mui/icons-material/LastPageRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import { AppShell } from '../components/layout/AppShell';
import { EmptyState } from '../components/ui/blocks';
import {
  WorkspaceBody,
  WorkspaceHeader,
  WorkspaceShell,
} from '../components/ui/WorkspaceShell';
import {
  BillDataTable,
  BulkActionBar,
  ConfirmDialog,
  FranchiseTransactionReport,
  FranchiseDetailHeader,
  FranchiseTilesColumn,
  InvoiceDataTable,
  InvoiceDetailDrawer,
  InvoicesPageActions,
  isInPeriod,
} from '../components/fas';
import { useFas } from '../state/fasStore';
import { otherFranchise } from '../data/mockFas';
import { isOtherFranchise } from '../utils/other';
import { billInvoiceIds, nextBillId } from '../utils/bills';
import { BillDetailDrawer } from '../components/fas/BillDetailDrawer';
import { ApproveBillDialog } from '../components/fas/ApproveBillDialog';
import { ApproveBillsDialog } from '../components/fas/ApproveBillsDialog';
import { CombineBillDialog } from '../components/fas/CombineBillDialog';
import { BillReviewDrawer, EditBillPanel } from '../components/fas/BillReviewDrawer';
import { InvoiceDocDrawer } from '../components/fas/InvoiceDocDrawer';
import { DrawerFooter } from '../components/fas/DrawerFooter';
import { PeriodMenu } from '../components/fas/PeriodMenu';
import { InvoiceSheetTable } from '../components/fas/InvoiceSheetTable';
import { BillSheetTable } from '../components/fas/BillSheetTable';
import { BillInvoiceItems, itemize } from '../components/fas/BillInvoiceItems';
import type { Bill, Invoice, PeriodKey } from '../types/fas';
import { computePayable, downloadCsv, formatDate, formatMoney, invoiceGross, round2, toCsv } from '../utils/payable';
import { colors, radius } from '../theme/tokens';
import { LayoutVariantToggle, baseLayout, isPolishedLayout, useLayoutVariant } from '../components/layout/LayoutVariantToggle';
import { BillLedgerTable } from '../components/fas/BillLedgerTable';
import { FranchiseIdentity, FranchiseRateTags, Kpi } from '../components/fas/FranchiseDetailHeader';
import { approvalOf, paymentStatusOf } from '../components/fas/sheetFormat';
import { FranchiseInfoButton } from '../components/fas/FranchiseInfoButton';
import { useOwnedFranchises, useRole } from '../state/auth';
import { usePermissions } from '../state/permissions';
import FranchiseReportPage from './FranchiseReportPage';
import { InvoiceLedgerDrawer } from '../components/fas/InvoiceLedgerDrawer';
import { InvoiceReconTable } from '../components/fas/InvoiceReconTable';
import { billNumber, buildInvoiceGroups, invoiceNumberCompact, invoiceNumberQbo } from '../utils/ledger';
import { APP_TIME_ZONE, STAT_PERIODS, STAT_PERIODS_E, STAT_PERIOD_LABEL, customRange, statPeriodRange, type DateRange, type StatPeriod } from '../utils/period';
import { StatPeriodSegments } from '../components/fas/StatPeriodSegments';
import { PeriodNavigator } from '../components/fas/PeriodNavigator';
import { QBO_IMPORT_HEADERS, billDueDate, billVendor, billVendorCode, franchiseVendor, nextBillNumber, qboBillNumber, qboImportRows } from '../utils/qboBill';
import { FranchiseMenu } from '../components/fas/FranchiseMenu';
import { CreateBillPanel } from '../components/fas/CreateBillPanel';
import AddRounded from '@mui/icons-material/AddRounded';
import { LATENCY, useSimulatedLoad } from '../utils/simulate';
import { useToast } from '../components/ui/Toast';

type WorkspaceTab = 'invoices' | 'bills' | 'reports' | 'payments';
const TAB_LABEL: Record<WorkspaceTab, string> = { invoices: 'Invoices', bills: 'Bills', reports: 'Reports', payments: 'Payments' };

/** Header "Create bill" button is temporarily hidden; set to true to show it again. */
const SHOW_CREATE_BILL = false;

/** Today as YYYY-MM-DD in local time. */
const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: APP_TIME_ZONE });

/** Franchise accounts get their own single-franchise report; everyone else the FAS workspace. */
export default function InvoicesPage() {
  const owned = useOwnedFranchises();
  return owned.length ? <FranchiseReportPage franchiseIds={owned} /> : <FasWorkspace />;
}

function FasWorkspace() {
  const {
    invoices,
    bills,
    franchises,
    companies,
    franchiseName,
    companyName,
    getInvoice,
    processInvoices,
    processInvoicesCombined,
    createBill,
    updateBill,
    setInvoiceRates,
    syncBills,
    resyncBill,
    markBillsPaid,
    approveBills,
    deleteBill,
    upsertFeeOverride,
  } = useFas();

  const [searchParams, setSearchParams] = useSearchParams();
  const [layoutChoice] = useLayoutVariant();
  /** Layout E adds "Other" (invoices with no franchise) as the menu's last entry. */
  const pageFranchises = useMemo(() => (layoutChoice === 'e' ? [...franchises, otherFranchise] : franchises), [layoutChoice, franchises]);
  /** Layout D renders layout C exactly; its design fixes come from the D theme (see AppShell). */
  const variant = baseLayout(layoutChoice);
  /** Layouts B and C share the ledger UI; C adds shared-bill links in the Bills table. */
  const ledger = variant !== 'a';
  const paidParam = searchParams.get('paid');
  const initialPaidFilter = paidParam === 'paid' || paidParam === 'unpaid' ? paidParam : '';

  /**
   * Payments view, Home Office (Scott) in layout E: his six payment stats, and the tabs Invoices, Bills and Payments,
   * with every control. The accountant (Tayyab) gets Invoices and Bills only, to review invoices and make bills.
   */
  const payments = useRole() === 'admin' && layoutChoice === 'e';
  // Optional deep link from the dashboard: ?franchise=<id>&tab=invoices|bills. Without them nothing changes.
  const [selectedFranchiseId, setSelectedFranchiseId] = useState(() => {
    const fromUrl = searchParams.get('franchise');
    if (fromUrl && pageFranchises.some((f) => f.id === fromUrl)) return fromUrl;
    return franchises[0]?.id ?? '';
  });
  const [tabState, setTab] = useState<WorkspaceTab>(() => (searchParams.get('tab') === 'bills' || (payments && layoutChoice !== 'e') ? 'bills' : 'invoices'));
  /** Layout E only: no Reports tab; landing on E from Reports shows Invoices. */
  const showReportsTab = layoutChoice !== 'e';
  // Settings → Roles & permissions: which tabs open, and which actions show.
  const { can } = usePermissions();
  const canCreateBill = can('bills.records', 'create');
  const canUpdateBill = can('bills.records', 'update');
  const canDeleteBill = can('bills.records', 'delete');
  // Layout E: the accountant has every Home Office control, plus the Payments tab.
  const canApprove = can('bills.approval', 'update');
  // Payments are made and recorded in QuickBooks; FAS only shows them, so nothing here marks a bill paid.
  const canPay = false;
  const canEditInvoice = can('invoices', 'update');
  const tabOpen = (t: WorkspaceTab) =>
    t === 'invoices' ? can('invoices') : t === 'bills' ? can('bills') : t === 'payments' ? false : !payments && showReportsTab && can('reports');
  const tab: WorkspaceTab = tabOpen(tabState) ? tabState : ((['invoices', 'bills', 'reports'] as const).find(tabOpen) ?? 'invoices');
  const [invoiceSelectedIds, setInvoiceSelectedIds] = useState<Set<string>>(new Set());
  /** The table's "Select all N billable invoices" note, shown above the bulk action bar; closing hides it until it changes. */
  const [selectNotice, setSelectNotice] = useState<SelectAllNotice | null>(null);
  const [noticeClosed, setNoticeClosed] = useState<string | null>(null);
  const [billSelectedIds, setBillSelectedIds] = useState<Set<string>>(new Set());
  const [drawerInvoiceId, setDrawerInvoiceId] = useState<string | null>(null);
  const [drawerBillId, setDrawerBillId] = useState<string | null>(null);
  const [drawerGroupKey, setDrawerGroupKey] = useState<string | null>(null);
  // Deep link from a notification: ?franchise=<id>&tab=bills&bill=<id> opens that bill, also when already on this page.
  // The link is used once: its bill params come off the URL straight away, so signing in again (which returns
  // to the last URL) or going back doesn't open that bill a second time.
  const linkedBill = searchParams.get('bill');
  useEffect(() => {
    if (!linkedBill || !bills.some((b) => b.id === linkedBill)) return;
    const fromUrl = searchParams.get('franchise');
    if (fromUrl && pageFranchises.some((f) => f.id === fromUrl)) setSelectedFranchiseId(fromUrl);
    setTab('bills');
    setDrawerBillId(linkedBill);
    const next = new URLSearchParams(searchParams);
    next.delete('bill');
    next.delete('at');
    setSearchParams(next, { replace: true });
  }, [linkedBill, bills, searchParams, pageFranchises, setSearchParams]);
  const [confirm, setConfirm] = useState<null | { type: 'delete' | 'resync'; bill: Bill }>(null);
  const notify = useToast();
  /** Franchise column open, or folded to a narrow rail (desktop). */
  const [franchiseColOpen, setFranchiseColOpen] = useState(true);
  /** Bill waiting on the approval confirmation (layout C). */
  const [approveBillId, setApproveBillId] = useState<string | null>(null);
  /** Bills in the bulk approve summary (layout C); null when closed. */
  const [bulkApproveIds, setBulkApproveIds] = useState<string[] | null>(null);
  const [bulkConfirm, setBulkConfirm] = useState<null | { type: 'process' | 'sync'; ids: string[] }>(null);
  const [createBillIds, setCreateBillIds] = useState<string[] | null>(null);
  /** Layout E: selected invoices waiting on the "Create one bill?" confirmation. */
  const [combineIds, setCombineIds] = useState<string[] | null>(null);
  /** Layout E Create bill panel: the invoices it starts with; null when closed. */
  const [newBillInvoiceIds, setNewBillInvoiceIds] = useState<string[] | null>(null);
  /** Layout E Edit bill panel (the Create bill form on an existing bill); null when closed. */
  const [editBillId, setEditBillId] = useState<string | null>(null);
  /** Edit bill was opened from the bill panel: closing it goes back there instead of to the table. */
  const [editFromPanel, setEditFromPanel] = useState(false);
  const [period, setPeriod] = useState<PeriodKey>('30d');

  const selectedFranchise = pageFranchises.find((f) => f.id === selectedFranchiseId);
  /** "Other": no franchise rates, so fee columns and the rates menu are left out. */
  const isOther = !!selectedFranchise?.isOther;
  const editBill = editBillId ? bills.find((b) => b.id === editBillId) : undefined;

  const franchiseInvoices = useMemo(
    () => invoices.filter((i) => i.franchiseId === selectedFranchiseId),
    [invoices, selectedFranchiseId],
  );

  const franchiseBills = useMemo(
    () => bills.filter((b) => b.franchiseId === selectedFranchiseId),
    [bills, selectedFranchiseId],
  );

  const companyCount = useMemo(
    () => companies.filter((c) => c.franchiseId === selectedFranchiseId).length,
    [companies, selectedFranchiseId],
  );

  const kpis = useMemo(() => {
    const paidCount = franchiseInvoices.filter((i) => i.paidStatus === 'paid').length;
    const unpaidCount = franchiseInvoices.filter((i) => i.paidStatus === 'unpaid').length;
    const billed = franchiseInvoices.reduce((s, i) => s + invoiceGross(i), 0);
    const processedCount = franchiseInvoices.filter((i) => i.status === 'processed').length;
    return { paidCount, unpaidCount, billed, processedCount };
  }, [franchiseInvoices]);

  // Layout B header: the dashboard's bill stats, scoped to this franchise (all time).

  /**
   * Layout B header: the franchise's money for today, this week (Monday to Sunday) or this month.
   * Gross receipts − Royalty & fees = Payout; Bills paid is what went out in the period.
   */
  const [statPeriodState, setStatPeriod] = useState<StatPeriod>(() => (layoutChoice === 'e' ? 'all' : 'week'));
  // Each layout offers its own periods; one the current layout lacks falls back to its default (E: All, others: This week).
  const statPeriod: StatPeriod =
    layoutChoice === 'e'
      ? STAT_PERIODS_E.includes(statPeriodState) ? statPeriodState : 'all'
      : STAT_PERIODS.includes(statPeriodState) ? statPeriodState : 'week';
  /** Layout E: a custom date range; while set it replaces the quick period everywhere it applies. */
  const [customPeriod, setCustomPeriod] = useState<DateRange | null>(null);
  const activeRange = useMemo(
    () => (layoutChoice === 'e' && customPeriod ? customRange(customPeriod) : statPeriodRange(statPeriod)),
    [layoutChoice, customPeriod, statPeriod],
  );
  const weekKpis = useMemo(() => {
    // Layout B's switch has no "All"; it falls back to this week.
    const { label: range, contains: inWeek } = variant === 'b' && statPeriod === 'all' ? statPeriodRange('week') : activeRange;
    let receipts = 0;
    let retained = 0;
    for (const inv of franchiseInvoices) {
      if (inv.paidStatus !== 'paid' || !inWeek(inv.invoiceDate)) continue;
      const p = computePayable(invoiceGross(inv), inv.royaltyPct, inv.feePct, inv.serviceFeePct);
      receipts += p.gross;
      retained += p.royalty + p.fees + p.service;
    }
    const paidOut = franchiseBills.filter((b) => inWeek(b.paidOn)).reduce((t, b) => t + b.amount, 0);
    return { receipts: round2(receipts), retained: round2(retained), payable: round2(receipts - retained), paidOut: round2(paidOut), range };
  }, [franchiseInvoices, franchiseBills, statPeriod, variant, activeRange]);

  // Layout D: the period segments (All / Today / This week / This month) also filter the tables,
  // invoices by invoice date and bills by bill date. Other layouts keep showing every row.
  const filterTablesByPeriod = isPolishedLayout(layoutChoice);
  /** Layout E only: no franchise column; the franchise is picked from a dropdown in the header. */
  const franchiseInHeader = layoutChoice === 'e';

  const sheetInvoices = useMemo(() => {
    if (!filterTablesByPeriod) return franchiseInvoices;
    return franchiseInvoices.filter((i) => activeRange.contains(i.invoiceDate));
  }, [filterTablesByPeriod, franchiseInvoices, activeRange]);
  const sheetBills = useMemo(() => {
    if (!filterTablesByPeriod) return franchiseBills;
    return franchiseBills.filter((b) => activeRange.contains(b.billDate));
  }, [filterTablesByPeriod, franchiseBills, activeRange]);
  /** The franchise's bills still waiting on approval, whatever the dates (the accountant's Awaiting approval stat). */
  const pendingBills = useMemo(() => franchiseBills.filter((b) => approvalOf(b) === 'pending'), [franchiseBills]);
  /** Layout E header: counts, open receivables (all unpaid invoices) and open balance (paid, not yet billed) for the period. */
  const eStats = useMemo(() => {
    let paid = 0;
    let unpaid = 0;
    let outstandingPaid = 0;
    let outstandingUnpaid = 0;
    // Counts follow the selected dates.
    for (const inv of sheetInvoices) {
      if (inv.paidStatus === 'paid') paid += 1;
      else unpaid += 1;
    }
    // Balances are as of today across all dates: what is still open doesn't depend on the period picked.
    for (const inv of franchiseInvoices) {
      if (inv.paidStatus !== 'paid') outstandingUnpaid += invoiceGross(inv);
      else if (inv.status === 'unprocessed') outstandingPaid += invoiceGross(inv);
    }
    const paidBills = sheetBills.filter((b) => !!b.paidOn).length;
    return {
      paid,
      unpaid,
      outstandingPaid: round2(outstandingPaid),
      outstandingUnpaid: round2(outstandingUnpaid),
      paidBills,
      unpaidBills: sheetBills.length - paidBills,
    };
  }, [sheetInvoices, sheetBills, franchiseInvoices]);
  /** Opening FAS, switching franchise or changing dates: the stats and table load briefly behind skeletons. */
  const dataLoading = useSimulatedLoad(`${selectedFranchiseId}|${activeRange.label}`, LATENCY.load);
  /** The table also loads when switching tabs (Bills ↔ Invoices); the stats above don't change with the tab. */
  const tableLoading = useSimulatedLoad(`${selectedFranchiseId}|${activeRange.label}|${tab}`, LATENCY.load);
  /** Bills just approved: their rows glow once. */
  const [flashIds, setFlashIds] = useState<ReadonlySet<string>>(new Set());
  const flashBills = (ids: string[]) => {
    setFlashIds(new Set(ids));
    window.setTimeout(() => setFlashIds(new Set()), 900);
  };
  const changeCustomPeriod = (r: DateRange | null) => {
    setCustomPeriod(r);
    if (filterTablesByPeriod) {
      setInvoiceSelectedIds(new Set());
      setBillSelectedIds(new Set());
    }
  };
  const changeStatPeriod = (p: StatPeriod) => {
    setStatPeriod(p);
    // Rows outside the new period leave the table, so drop the selection rather than act on hidden rows.
    if (filterTablesByPeriod) {
      setInvoiceSelectedIds(new Set());
      setBillSelectedIds(new Set());
    }
  };

  const drawerInvoice = drawerInvoiceId
    ? invoices.find((i) => i.id === drawerInvoiceId)
    : undefined;
  const drawerBreakdown = drawerInvoice
    ? computePayable(invoiceGross(drawerInvoice), drawerInvoice.royaltyPct, drawerInvoice.feePct, drawerInvoice.serviceFeePct)
    : null;
  const canProcessDrawer =
    !!drawerInvoice &&
    drawerInvoice.paidStatus === 'paid' &&
    drawerInvoice.status === 'unprocessed';

  const relatedBillForDrawer = drawerInvoice
    ? bills.find((b) => billInvoiceIds(b).includes(drawerInvoice.id))
    : undefined;

  const drawerBill = drawerBillId ? bills.find((b) => b.id === drawerBillId) : undefined;
  const approveBill = (approveBillId && bills.find((b) => b.id === approveBillId)) || null;
  // Prev / Next in the layout C bill review: the franchise's bills, newest bill date first (the register's order).
  const reviewOrder = useMemo(
    () => [...franchiseBills].sort((a, b) => b.billDate.localeCompare(a.billDate) || a.id.localeCompare(b.id)).map((b) => b.id),
    [franchiseBills],
  );
  const reviewIndex = drawerBillId ? reviewOrder.indexOf(drawerBillId) : -1;

  const invoiceNumberOf = (id: string) => getInvoice(id)?.number ?? id;
  /** Layout E numbers bills the QuickBooks way (vendor code + count, FG-00012-008); other layouts keep the invoice-based number. */
  const layoutE = layoutChoice === 'e';
  const franchiseOf = useCallback((id: string) => pageFranchises.find((f) => f.id === id), [pageFranchises]);
  /** A bill's number; a bill created this moment isn't in the list yet, so it gets the next number for today. */
  const qboNumberOf = useCallback(
    (b: Pick<Bill, 'id' | 'franchiseId'>) => {
      const bill = bills.find((x) => x.id === b.id);
      return bill ? qboBillNumber(bill) : nextBillNumber(bills, billVendorCode(b.franchiseId, pageFranchises));
    },
    [bills, pageFranchises],
  );
  const dueDateOf = useCallback((b: Bill) => billDueDate(b, franchiseOf(b.franchiseId)), [franchiseOf]);
  /** Payments tab: who each bill pays ("FG-00001 Lone Star Air Filter Services LLC"). */
  const payeeOf = useCallback((b: Bill) => {
    const f = franchiseOf(b.franchiseId);
    return f ? billVendor(b, f) : franchiseName(b.franchiseId);
  }, [franchiseOf, franchiseName]);
  /** Payments tab: the selected franchise's bills due in the selected dates. */
  const paymentBills = useMemo(
    () => (filterTablesByPeriod ? franchiseBills.filter((b) => activeRange.contains(dueDateOf(b))) : franchiseBills),
    [filterTablesByPeriod, franchiseBills, activeRange, dueDateOf],
  );
  /**
   * Payments stats (accountant), for the selected franchise. Counts: paid and unpaid follow the selected dates
   * (by bill date, like the Bills table); overdue and awaiting approval cover every bill as of today. Amounts: overdue
   * and the ending balance (everything not yet paid), as of today.
   */
  const payStats = useMemo(() => {
    const today = todayIso();
    const t = { paidBills: 0, unpaidBills: 0, overdueCount: 0, awaitingCount: pendingBills.length, overdue: 0, balance: 0 };
    for (const b of sheetBills) {
      if (b.paidOn) t.paidBills += 1;
      else t.unpaidBills += 1;
    }
    for (const b of franchiseBills) {
      const s = paymentStatusOf(b, dueDateOf(b), today);
      if (s === 'paid') continue;
      t.balance += b.amount;
      if (s === 'overdue') {
        t.overdue += b.amount;
        t.overdueCount += 1;
      }
    }
    return { ...t, overdue: round2(t.overdue), balance: round2(t.balance) };
  }, [sheetBills, pendingBills, franchiseBills, dueDateOf]);
  /**
   * Accountant: the page header's left side, full width: the picked franchise with its details tooltip (or a prompt
   * to pick one) at the start, the franchise dropdown at the end. The date filters and Export sit right of a divider.
   */
  const payHeaderFranchise = selectedFranchise ? (
    <Box sx={{ minWidth: 0 }}>
      {/* Name, then the same rate tags as the Home Office header (Royalty, Territory when charged). */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
        <Typography sx={{ fontSize: 20, fontWeight: 700, color: colors.ink, letterSpacing: '-0.02em', lineHeight: 1.3 }} noWrap>
          {selectedFranchise.name}
        </Typography>
        <FranchiseRateTags franchise={selectedFranchise} />
      </Box>
      <Typography sx={{ fontSize: 13, fontWeight: 500, color: colors.ink700, lineHeight: 1.4 }} noWrap>
        {franchiseVendor(selectedFranchise).name ?? selectedFranchise.territory}
      </Typography>
    </Box>
  ) : (
    'Select a franchise'
  );
  const payHeaderTitle = (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, minWidth: 0 }}>
      <Box sx={{ minWidth: 0 }}>{payHeaderFranchise}</Box>
      {/* The franchise's details (info) sit just before the franchise dropdown. */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
        {selectedFranchise && (
          <FranchiseInfoButton
            franchise={selectedFranchise}
            companyNames={companies.filter((c) => c.franchiseId === selectedFranchise.id).map((c) => c.name)}
            invoices={franchiseInvoices}
            bills={franchiseBills}
            royaltyPct={selectedFranchise.royaltyPct ?? 0}
            feePct={selectedFranchise.feePct ?? 0}
          />
        )}
        <FranchiseMenu franchises={pageFranchises} value={selectedFranchiseId} onChange={(id) => selectFranchise(id)} />
      </Box>
    </Box>
  );
  /** Downloads bills in QuickBooks' bill import format (layout E). */
  const exportQbo = (list: Bill[]) => {
    const { rows, billCount, skipped } = qboImportRows(list, franchiseOf, getInvoice, companyName);
    if (!billCount) return notify('Nothing to export', { variant: 'error' });
    downloadCsv(`quickbooks-bills-all-time-${new Date().toISOString().slice(0, 10)}.csv`, toCsv([...QBO_IMPORT_HEADERS], rows));
    notify(`Exported ${billCount} bill${billCount === 1 ? '' : 's'} for QuickBooks${skipped ? ` · ${skipped} skipped` : ''}`);
  };
  const shownBillNumber = (b: Bill) => (layoutE ? qboNumberOf(b) : billNumber(b, invoiceNumberOf, 'compact'));
  const grossOf = useCallback((id: string) => {
    const inv = getInvoice(id);
    return inv ? invoiceGross(inv) : 0;
  }, [getInvoice]);
  // Layout C bill sheet lookups (stable so its line list only rebuilds when data changes).
  /** Invoice numbers on screen: US_232332 in layout E (as in QuickBooks), I232332 in layouts C and D. */
  const shownInvoiceNumber = layoutChoice === 'e' ? invoiceNumberQbo : invoiceNumberCompact;
  const sheetInvoiceNumber = useCallback((id: string) => shownInvoiceNumber(getInvoice(id)?.number ?? id), [getInvoice, shownInvoiceNumber]);
  // Layout C shows invoice numbers without the underscore (INV325123); the data keeps its own.
  const compactIds = variant === 'c';
  const drawerInvoiceShown = drawerInvoice && compactIds ? { ...drawerInvoice, number: shownInvoiceNumber(drawerInvoice.number) } : drawerInvoice;
  const getInvoiceShown = useCallback(
    (id: string) => {
      const inv = getInvoice(id);
      return inv && compactIds ? { ...inv, number: shownInvoiceNumber(inv.number) } : inv;
    },
    [getInvoice, compactIds, shownInvoiceNumber],
  );
  const sheetInvoiceCompany = useCallback(
    (id: string) => {
      const inv = getInvoice(id);
      return inv ? companyName(inv.companyId) : '';
    },
    [getInvoice, companyName],
  );
  const sheetInvoiceRates = useCallback(
    (id: string) => {
      const inv = getInvoice(id);
      return { royaltyPct: inv?.royaltyPct ?? 0, feePct: inv?.feePct ?? 0, serviceFeePct: inv?.serviceFeePct ?? 0 };
    },
    [getInvoice],
  );
  const drawerGroup = useMemo(
    () =>
      drawerGroupKey
        ? buildInvoiceGroups(franchiseBills, (id) => getInvoice(id)?.number ?? id, companyName).find((g) => g.key === drawerGroupKey)
        : undefined,
    [drawerGroupKey, franchiseBills, getInvoice, companyName],
  );

  const openRelatedBill = () => {
    if (!relatedBillForDrawer) return;
    setDrawerInvoiceId(null);
    setTab('bills');
    setDrawerBillId(relatedBillForDrawer.id);
  };

  const selectFranchise = (id: string) => {
    setSelectedFranchiseId(id);
    setInvoiceSelectedIds(new Set());
    setBillSelectedIds(new Set());
    setDrawerInvoiceId(null);
    setDrawerBillId(null);
    setDrawerGroupKey(null);
  };

  const toggleInvoiceSelect = (id: string) => {
    setInvoiceSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleInvoiceSelectAll = (ids: string[]) => {
    setInvoiceSelectedIds((prev) => {
      const next = new Set(prev);
      const allOn = ids.length > 0 && ids.every((id) => next.has(id));
      if (allOn) ids.forEach((id) => next.delete(id));
      else ids.forEach((id) => next.add(id));
      return next;
    });
  };

  const toggleBillSelect = (id: string) => {
    setBillSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleBillSelectAll = (ids: string[]) => {
    setBillSelectedIds((prev) => {
      const next = new Set(prev);
      const allOn = ids.length > 0 && ids.every((id) => next.has(id));
      if (allOn) ids.forEach((id) => next.delete(id));
      else ids.forEach((id) => next.add(id));
      return next;
    });
  };

  const processIds = (ids: string[]) => {
    const { created, skipped } = processInvoices(ids);
    setInvoiceSelectedIds(new Set());
    notify(
      created
        ? `Created ${created} bill${created === 1 ? '' : 's'}${skipped ? ` · ${skipped} skipped` : ''}`
        : `Nothing processed${skipped ? ` · ${skipped} skipped (already processed or unpaid)` : ''}`,
      { variant: created ? 'success' : 'error' },
    );
  };

  /**
   * Layout E: the bulk bar's Create bill makes one bill from the selected invoices straight away and opens it.
   * The Create a New Bill form is only for the header's "Create bill".
   */
  const createBillFromSelection = (ids: string[]) => {
    const { billIds, included, skipped } = processInvoicesCombined(ids);
    setInvoiceSelectedIds(new Set());
    if (!billIds.length) {
      notify(`Nothing to bill${skipped ? ` · ${skipped} skipped (unpaid or already billed)` : ''}`, { variant: 'error' });
      return;
    }
    setTab('bills');
    setDrawerInvoiceId(null);
    setDrawerBillId(billIds[0]);
    notify(
      `Bill ${qboNumberOf({ id: billIds[0], franchiseId: selectedFranchiseId })} created from ${included} invoice${included === 1 ? '' : 's'}${skipped ? ` · ${skipped} skipped` : ''}`,
    );
  };

  const createBillInvoices = useMemo(
    () =>
      (createBillIds ?? [])
        .map((id) => invoices.find((i) => i.id === id))
        .filter((i): i is NonNullable<typeof i> => !!i && i.paidStatus === 'paid' && i.status !== 'processed'),
    [createBillIds, invoices],
  );
  const createBillSummary = useMemo(() => itemize(createBillInvoices), [createBillInvoices]);
  const combineInvoices = useMemo(
    () =>
      (combineIds ?? [])
        .map((id) => invoices.find((i) => i.id === id))
        .filter((i): i is NonNullable<typeof i> => !!i && i.paidStatus === 'paid' && i.status !== 'processed'),
    [combineIds, invoices],
  );

  const syncable = [...billSelectedIds].filter((id) => {
    const b = bills.find((x) => x.id === id);
    return b && b.status !== 'synced';
  });

  const markPaid = (ids: string[]) => {
    markBillsPaid(ids);
    setBillSelectedIds(new Set());
    notify('Marked as paid to the franchise');
  };
  const unpaidSelected = [...billSelectedIds].filter((id) => !bills.find((b) => b.id === id)?.paidOn);
  // Layout D also leaves out bills already paid to the franchise; they are past approval.
  /** Accountant: selected bills that are approved and not yet paid. */
  const payableSelected = [...billSelectedIds].filter((id) => {
    const b = bills.find((x) => x.id === id);
    return !!b?.approvedOn && !b.paidOn;
  });
  const approvableSelected = [...billSelectedIds].filter((id) => {
    const b = bills.find((x) => x.id === id);
    return !!b && !b.approvedOn && !(isPolishedLayout(layoutChoice) && b.paidOn);
  });

  const bulkCount =
    tab === 'invoices' ? invoiceSelectedIds.size : tab === 'bills' ? billSelectedIds.size : 0;

  /** Layout E: the table showing (its columns, filtered rows and totals), exported as Excel or PDF like the franchise owner's report. */
  const tableExport = useRef<(() => SheetExport) | null>(null);
  /**
   * Header Export: the selected franchise's invoices, bills or payments for the selected dates, as an Excel file,
   * whichever tab is open.
   */
  const exportReport = (kind: 'invoices' | 'bills' | 'payments') => {
    if (!selectedFranchise) return;
    const build = <R,>(title: string, rows: R[], dateOf: (r: R) => string, cols: { header: string; money?: boolean; total?: boolean; value: (r: R) => string | number }[]) => {
      const legal = selectedFranchise.isOther ? '' : franchiseVendor(selectedFranchise).name;
      const table = {
        title,
        subtitle: [selectedFranchise.name, legal, reportPeriodFor(customPeriod, rows.map(dateOf))].filter(Boolean).join(' · '),
        headers: cols.map((c) => c.header),
        money: cols.map((c) => !!c.money),
        rows: rows.map((r) => cols.map((c) => c.value(r))),
        totals: cols.map((c, i) => (i === 0 ? 'Total' : c.total ? round2(rows.reduce((t, r) => t + Number(c.value(r)), 0)) : null)),
      };
      const code = selectedFranchise.isOther ? 'Other' : franchiseVendor(selectedFranchise).code;
      exportXlsx(`${code} ${title}.xlsx`, table).catch(() => notify('Couldn’t create the Excel file'));
    };
    if (kind === 'invoices') {
      const split = (inv: Invoice) => computePayable(invoiceGross(inv), inv.royaltyPct, inv.feePct, inv.serviceFeePct);
      build('Invoices', sheetInvoices, (i) => i.invoiceDate, [
        { header: 'Invoice date', value: (i) => formatDate(i.invoiceDate) },
        { header: 'Invoice #', value: (i) => shownInvoiceNumber(i.number) },
        { header: 'Customer', value: (i) => companyName(i.companyId) },
        { header: 'Invoice status', value: (i) => (i.paidStatus === 'paid' ? 'Paid' : 'Unpaid') },
        { header: 'Amount', money: true, total: true, value: (i) => split(i).gross },
        { header: 'Payout', money: true, total: true, value: (i) => split(i).payable },
        { header: 'Royalty', money: true, total: true, value: (i) => split(i).royalty },
        { header: 'Territory fee', money: true, total: true, value: (i) => split(i).fees },
        { header: 'Billing status', value: (i) => (i.status === 'processed' ? 'Billed' : 'Unbilled') },
      ]);
    } else if (kind === 'bills') {
      build('Bills', sheetBills, (b) => b.billDate, [
        { header: 'Bill date', value: (b) => formatDate(b.billDate) },
        { header: 'Bill #', value: (b) => qboNumberOf(b) },
        { header: 'Invoices', value: (b) => billInvoiceIds(b).map(sheetInvoiceNumber).join(', ') },
        { header: 'Customer', value: (b) => [...new Set(billInvoiceIds(b).map((id) => sheetInvoiceCompany(id)))].join(', ') },
        { header: 'Amount', money: true, total: true, value: (b) => b.gross },
        { header: 'Royalty', money: true, total: true, value: (b) => b.royalty },
        { header: 'Payout', money: true, total: true, value: (b) => b.amount },
        { header: 'Bill status', value: (b) => (b.paidOn ? 'Paid' : 'Unpaid') },
        { header: 'Approval', value: (b) => (approvalOf(b) === 'approved' ? 'Approved' : 'Pending') },
      ]);
    } else {
      build('Payments', paymentLines(paymentBills, qboNumberOf, payeeOf, dueDateOf), (l) => l.bill.billDate, [
        { header: 'Bill date', value: (l) => formatDate(l.bill.billDate) },
        { header: 'Bill #', value: (l) => l.billNo },
        { header: 'Payee', value: (l) => l.payee },
        { header: 'Due date', value: (l) => formatDate(l.due) },
        { header: 'Payment status', value: (l) => `${l.label} · ${l.sub}` },
        { header: 'Payout', money: true, total: true, value: (l) => l.payout },
      ]);
    }
  };

  /** Header Export menu (layout E: Excel and PDF of the table showing). */
  const exportMenu = (
    <InvoicesPageActions
      hideActions
      paymentsOnly={payments}
      toolbar={layoutE}
      franchises={franchises}
      invoices={invoices}
      bills={bills}
      franchiseName={franchiseName}
      companyName={companyName}
      onProcessAll={(ids) => setBulkConfirm({ type: 'process', ids })}
      onSyncAll={(ids) => setBulkConfirm({ type: 'sync', ids })}
      invoiceNumber={layoutE ? invoiceNumberQbo : undefined}
      // Home Office and the accountant: pick the report; every one downloads as Excel.
      reports={
        layoutE
          ? [
              { label: 'Invoices', onExport: () => exportReport('invoices') },
              { label: 'Bills', onExport: () => exportReport('bills') },
            ]
          : undefined
      }
      qboExport={
        layoutE && selectedFranchise
          ? {
              // Export is always all time, every franchise, whatever the period filter shows.
              count: bills.length,
              onExport: () => exportQbo(bills),
            }
          : undefined
      }
    />
  );

  return (
    <AppShell
      crumbs={[{ label: 'FAS' }]}
      topBarActions={
        <>
          {/* Layout E (Home Office): the franchise picker sits left of the bell. */}
          {franchiseInHeader && (
            <FranchiseMenu franchises={pageFranchises} value={selectedFranchiseId} onChange={selectFranchise} />
          )}
          <LayoutVariantToggle />
        </>
      }
    >
      <WorkspaceShell>
        <WorkspaceHeader
          // Layout E (Home Office): the franchise dropdown takes the title's place; dates and Export stay on the right.
          title={
            payments && !franchiseInHeader ? (
              payHeaderTitle
            ) : franchiseInHeader ? (
              selectedFranchise ? (
                <FranchiseIdentity
                  key={selectedFranchise.id}
                  franchise={selectedFranchise}
                  companyNames={companies.filter((c) => c.franchiseId === selectedFranchise.id).map((c) => c.name)}
                  invoices={franchiseInvoices}
                  bills={franchiseBills}
                  onApplyCharges={({ royaltyPct, feePct, serviceFeePct }) => {
                    upsertFeeOverride({ franchiseId: selectedFranchise.id, royaltyPct, feePct, serviceFeePct });
                    notify(`Service charges updated for ${selectedFranchise.name}`);
                  }}
                />
              ) : (
                'Select a franchise'
              )
            ) : (
              'Financial Accounting Standards'
            )
          }
          subtitle={variant === 'c' ? undefined :'Select a franchise, review invoices and bills, then process payables.'}
          gutter={variant === 'c' ? 4 : undefined}
          actions={
            <>
            {/* Layout E: period, then Export at the far right (the franchise menu is in the title). */}
            {/* Layout E: ‹ date › stepper with All / Today / This month; it sets the range used everywhere. */}
            {/* Full header height: cancels the header's 12px top and bottom padding. 32px either side: 16px header gap
                plus 16px on the left, 24px plus the actions' 8px gap on the right. */}
            {payments && !layoutE && <Divider orientation="vertical" flexItem sx={{ ml: '16px', mr: '24px', my: -1.5, borderColor: colors.line }} />}
            {layoutE && <PeriodNavigator onChange={changeCustomPeriod} />}
            {variant === 'c' && !layoutE && (
              <StatPeriodSegments
                value={statPeriod}
                onChange={changeStatPeriod}
                variantE={layoutE}
                custom={layoutE ? customPeriod : null}
                onCustomChange={layoutE ? changeCustomPeriod : undefined}
              />
            )}
            {exportMenu}
            {/* Create bill: temporarily hidden (SHOW_CREATE_BILL). */}
            {SHOW_CREATE_BILL && layoutE && selectedFranchise && canCreateBill && (
              <Button
                variant="contained"
                startIcon={<AddRounded />}
                onClick={() => setNewBillInvoiceIds([...invoiceSelectedIds])}
                sx={{ height: 36, px: 1.75, borderRadius: '8px', fontSize: 13, fontWeight: 500, textTransform: 'none', boxShadow: 'none', whiteSpace: 'nowrap' }}
              >
                Create bill
              </Button>
            )}
            </>
          }
        />

        <WorkspaceBody scroll={false}>
          <Box
            sx={{
              flex: 1,
              minHeight: 0,
              display: 'grid',
              gridTemplateColumns: franchiseInHeader
                ? 'minmax(0, 1fr)'
                : { xs: '1fr', md: `${franchiseColOpen ? 260 : 44}px minmax(0, 1fr)` },
              transition: 'grid-template-columns 220ms cubic-bezier(0.2, 0, 0, 1)',
              gridTemplateRows: franchiseInHeader ? '1fr' : { xs: 'minmax(180px, 26vh) 1fr', md: '1fr' },
              overflow: 'hidden',
              bgcolor: colors.paper,
            }}
          >
            {!franchiseInHeader && (
            <Box
              sx={{
                position: 'relative',
                borderRight: { md: `1px solid ${colors.line}` },
                borderBottom: { xs: `1px solid ${colors.line}`, md: 'none' },
                minHeight: 0,
              }}
            >
              <Box sx={{ height: '100%', overflow: 'hidden' }}>
                {franchiseColOpen ? (
                  <FranchiseTilesColumn
                    franchises={franchises}
                    invoices={invoices}
                    bills={bills}
                    selectedId={selectedFranchiseId}
                    onSelect={selectFranchise}
                    variant={variant}
                  />
                ) : (
                  // Collapsed rail: the column title runs down the edge; clicking anywhere reopens it.
                  <ButtonBase
                    onClick={() => setFranchiseColOpen(true)}
                    aria-label="Expand franchises"
                    sx={{
                      width: '100%',
                      height: '100%',
                      alignItems: 'flex-start',
                      justifyContent: 'center',
                      pt: 2.5,
                      bgcolor: colors.surfaceAlt,
                      '&:hover': { bgcolor: colors.surface },
                    }}
                  >
                    <Typography sx={{ writingMode: 'vertical-rl', fontSize: 13, fontWeight: 600, color: colors.ink700, whiteSpace: 'nowrap' }}>
                      Franchises ({franchises.length})
                    </Typography>
                  </ButtonBase>
                )}
              </Box>

              {/* Edge toggle: white circle, light grey ring, grey |< / >| glyph. */}
              <ButtonBase
                onClick={() => setFranchiseColOpen((v) => !v)}
                aria-label={franchiseColOpen ? 'Collapse franchises' : 'Expand franchises'}
                aria-expanded={franchiseColOpen}
                sx={{
                  display: { xs: 'none', md: 'inline-flex' },
                  position: 'absolute',
                  top: '50%',
                  right: -14,
                  zIndex: 3,
                  width: 28,
                  height: 28,
                  borderRadius: '50%',
                  bgcolor: colors.paper,
                  border: `1px solid ${colors.line}`,
                  color: colors.ink600,
                  boxShadow: '0 1px 2px rgba(16, 24, 40, 0.06)',
                  transform: 'translateY(-50%)',
                  transition: 'color 150ms ease, border-color 150ms ease',
                  '&:hover': { color: colors.ink, borderColor: colors.ink400 },
                }}
              >
                {franchiseColOpen ? <FirstPageRounded sx={{ fontSize: 18 }} /> : <LastPageRounded sx={{ fontSize: 18 }} />}
              </ButtonBase>
            </Box>
            )}

            <Box
              sx={{
                minHeight: 0,
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                bgcolor: colors.paper,
              }}
            >
              {!selectedFranchise ? (
                <EmptyState
                  title="Select a franchise"
                  description={
                    franchiseInHeader
                      ? 'Pick a franchise from the menu above to view invoices, bills, and reports.'
                      : 'Pick a franchise from the left to view invoices, bills, and reports.'
                  }
                />
              ) : (
                <>
                  <FranchiseDetailHeader
                    key={selectedFranchise.id}
                    franchise={selectedFranchise}
                    hideCharges={payments}
                    statsOnly={payments || layoutE}
                    companyCount={companyCount}
                    kpis={kpis}
                    companyNames={companies.filter((c) => c.franchiseId === selectedFranchise.id).map((c) => c.name)}
                    invoices={franchiseInvoices}
                    bills={franchiseBills}
                    showRates={ledger}
                    legalLine={layoutE}
                    flushStats={variant === 'c'}
                    gutter={variant === 'c' ? 4 : undefined}
                    statsHeader={
                      variant === 'b' ? <StatPeriodMenu value={statPeriod} onChange={setStatPeriod} /> : undefined
                    }
                    statCells={
                      // The accountant always sees his six payment stats.
                      payments
                        ? [
                            <Kpi
                              key="paidBills"
                              loading={dataLoading}
                              dotColumn={colors.green}
                              info="Total bills paid to franchise"
                              status="Paid bills"
                              value={String(payStats.paidBills)}
                            />,
                            <Kpi
                              key="unpaidBills"
                              loading={dataLoading}
                              dotColumn={colors.amber}
                              info="Total bills not paid to franchise"
                              status="Unpaid bills"
                              value={String(payStats.unpaidBills)}
                            />,
                            <Kpi
                              key="awaiting"
                              loading={dataLoading}
                              dotColumn={colors.purple}
                              info="Bills awaiting approval"
                              status="Pending bills"
                              value={String(payStats.awaitingCount)}
                            />,
                            <Kpi
                              key="overdueBills"
                              loading={dataLoading}
                              dotColumn={colors.red}
                              info="Bills past due date"
                              status="Overdue bills"
                              value={String(payStats.overdueCount)}
                            />,
                            <Kpi
                              key="overdue"
                              loading={dataLoading}
                              dotColumn={colors.amber}
                              info="Total amount of bills past due date"
                              status="Overdue amount"
                              value={formatMoney(payStats.overdue)}
                              valueColor={colors.ink}
                            />,
                            <Kpi
                              key="balance"
                              loading={dataLoading}
                              dotColumn={colors.red}
                              info="Total amount of bills to be paid to franchise"
                              status="Ending balance"
                              value={formatMoney(payStats.balance)}
                              valueColor={colors.red}
                            />,
                          ]
                        : layoutE
                        ? [
                            // Layout E: the first two stats are counts for the open tab; both tabs end with the unbilled invoice amounts.
                            ...(tab === 'bills'
                              ? [
                                  <Kpi
                                    key="paidBills"
                                    loading={dataLoading}
                                    dotColumn={colors.green}
                                    info="Total bills paid to franchise"
                                    status="Paid bills"
                                    value={String(eStats.paidBills)}
                                  />,
                                  <Kpi
                                    key="unpaidBills"
                                    loading={dataLoading}
                                    dotColumn={colors.amber}
                                    info="Total bills pending payment to franchise"
                                    status="Unpaid bills"
                                    value={String(eStats.unpaidBills)}
                                  />,
                                ]
                              : [
                                  <Kpi
                                    key="paid"
                                    loading={dataLoading}
                                    dotColumn={colors.green}
                                    info="Total invoices paid by customer"
                                    status="Paid invoices"
                                    value={String(eStats.paid)}
                                  />,
                                  <Kpi
                                    key="unpaid"
                                    loading={dataLoading}
                                    dotColumn={colors.amber}
                                    info="Total invoices to be paid by customer"
                                    status="Unpaid invoices"
                                    value={String(eStats.unpaid)}
                                  />,
                                ]),
                            <Kpi
                              key="outstandingUnpaid"
                              loading={dataLoading}
                              dotColumn={colors.purple}
                              info="Amount due from customers"
                              status="Receivable Amount"
                              value={formatMoney(eStats.outstandingUnpaid)}
                            />,
                            <Kpi
                              key="outstandingPaid"
                              loading={dataLoading}
                              dotColumn={colors.red}
                              info="Total amount of paid invoices to bill"
                              status="Ending balance"
                              value={formatMoney(eStats.outstandingPaid)}
                              valueColor={colors.red}
                            />,
                          ]
                        : ledger
                        ? [
                            <Kpi
                              key="receipts"
                              dotColumn={variant === 'c' ? colors.blue : undefined}
                              hint={weekKpis.range}
                              card={variant === 'b'}
                              status="Gross receipts"
                              value={formatMoney(weekKpis.receipts)}
                            />,
                            <Kpi
                              key="retained"
                              dotColumn={variant === 'c' ? colors.purple : undefined}
                              hint={weekKpis.range}
                              card={variant === 'b'}
                              status="Fees"
                              value={formatMoney(weekKpis.retained)}
                            />,
                            <Kpi
                              key="payable"
                              dotColumn={variant === 'c' ? colors.amber : undefined}
                              hint={weekKpis.range}
                              card={variant === 'b'}
                              status="Payout"
                              value={formatMoney(weekKpis.payable)}
                            />,
                            <Kpi
                              key="paidout"
                              dotColumn={variant === 'c' ? colors.green : undefined}
                              hint={weekKpis.range}
                              card={variant === 'b'}
                              status="Bills paid"
                              value={formatMoney(weekKpis.paidOut)}
                            />,
                          ]
                        : undefined
                    }
                    onApplyCharges={({ royaltyPct, feePct, serviceFeePct }) => {
                      upsertFeeOverride({ franchiseId: selectedFranchise.id, royaltyPct, feePct, serviceFeePct });
                      notify(`Service charges updated for ${selectedFranchise.name}`);
                    }}
                  />

                  <Box
                    sx={{
                      px: variant === 'c' ? 4 : 2.5,
                      borderBottom: `1px solid ${colors.line}`,
                      flexShrink: 0,
                      bgcolor: colors.paper,
                    }}
                  >
                    <Tabs
                      value={tab}
                      onChange={(_, v) => {
                        setTab(v as WorkspaceTab);
                        setDrawerInvoiceId(null);
                        setDrawerBillId(null);
                        setDrawerGroupKey(null);
                      }}
                      sx={{
                        minHeight: 0,
                        borderBottom: 'none',
                        '& .MuiTabs-flexContainer': { gap: 0.5 },
                        '& .MuiTabs-indicator': {
                          height: 2.5,
                          borderRadius: 0,
                          bgcolor: colors.green,
                        },
                        '& .MuiTab-root': {
                          minHeight: 0,
                          minWidth: 0,
                          px: 1.5,
                          pt: 1.75,
                          pb: 1.5,
                          fontSize: 12,
                          fontWeight: 500,
                          textTransform: 'none',
                          color: colors.ink600,
                          '&.Mui-selected': {
                            color: colors.ink,
                          },
                        },
                      }}
                    >
                      {/* Accountant: Bills, Invoices. Everyone else: Invoices, Bills, Reports. */}
                      {(payments ? (layoutE ? (['invoices', 'bills'] as const) : (['bills', 'invoices'] as const)) : (['invoices', 'bills', 'reports'] as const)).map(
                        (t) => tabOpen(t) && <Tab key={t} value={t} label={TAB_LABEL[t]} disableRipple />,
                      )}
                    </Tabs>
                  </Box>

                  <Box sx={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
                    {tab === 'invoices' && variant === 'c' && (
                      <InvoiceSheetTable
                        key={selectedFranchise.id}
                        exportRef={tableExport}
                        loading={tableLoading}
                        invoices={sheetInvoices}
                        layoutE={layoutE}
                        feeless={isOther}
                        onApprove={layoutE && canCreateBill ? (id) => processIds([id]) : undefined}
                        bills={franchiseBills}
                        companyName={companyName}
                        selectedIds={invoiceSelectedIds}
                        onToggleSelect={toggleInvoiceSelect}
                        onToggleSelectAll={toggleInvoiceSelectAll}
                        onSelectIds={(ids) => setInvoiceSelectedIds(new Set(ids))}
                        onClearSelection={() => setInvoiceSelectedIds(new Set())}
                        onSelectAllNotice={setSelectNotice}
                        onRowClick={(id) => setDrawerInvoiceId(id)}
                        activeId={drawerInvoiceId}
                      />
                    )}

                    {tab === 'invoices' && variant === 'b' && (
                      <InvoiceReconTable
                        key={selectedFranchise.id}
                        invoices={franchiseInvoices}
                        bills={franchiseBills}
                        franchise={selectedFranchise}
                        companyName={companyName}
                        selectedIds={invoiceSelectedIds}
                        onToggleSelect={toggleInvoiceSelect}
                        onToggleSelectAll={toggleInvoiceSelectAll}
                        onRowClick={(id) => setDrawerInvoiceId(id)}
                        activeId={drawerInvoiceId}
                      />
                    )}

                    {tab === 'invoices' && variant === 'a' && (
                      <InvoiceDataTable
                        initialPaidFilter={initialPaidFilter}
                        invoices={franchiseInvoices}
                        companyName={companyName}
                        selectedIds={invoiceSelectedIds}
                        onToggleSelect={toggleInvoiceSelect}
                        onToggleSelectAll={toggleInvoiceSelectAll}
                        onRowClick={(id) => setDrawerInvoiceId(id)}
                        activeId={drawerInvoiceId}
                      />
                    )}

                    {tab === 'payments' && variant === 'c' && (
                      <PaymentsTable
                        key={`${selectedFranchise.id}:payments`}
                        exportRef={tableExport}
                        loading={tableLoading}
                        bills={paymentBills}
                        numberOf={qboNumberOf}
                        payeeOf={payeeOf}
                        dueOf={dueDateOf}
                        invoiceNumber={sheetInvoiceNumber}
                        invoiceCompany={sheetInvoiceCompany}
                        onOpenInvoice={(id) => {
                          setDrawerBillId(null);
                          setDrawerInvoiceId(id);
                        }}
                        activeId={drawerBillId}
                        onOpen={(id) => {
                          setDrawerInvoiceId(null);
                          setDrawerBillId(id);
                        }}
                      />
                    )}

                    {/* Home Office (payments view): Bills is the payments table with every bill, the bill columns in Customize. */}
                    {tab === 'bills' && variant === 'c' && payments && layoutE && (
                      <PaymentsTable
                        key={`${selectedFranchise.id}:bills`}
                        exportRef={tableExport}
                        loading={tableLoading}
                        bills={sheetBills}
                        includePending
                        defaultPayout="overdue"
                        noun={['bill', 'bills']}
                        flashBillIds={flashIds}
                        onApprove={canApprove ? setApproveBillId : undefined}
                        onEdit={canUpdateBill ? (id) => { setEditFromPanel(false); setEditBillId(id); } : undefined}
                        selectedIds={billSelectedIds}
                        onToggleSelect={toggleBillSelect}
                        onToggleSelectAll={toggleBillSelectAll}
                        numberOf={qboNumberOf}
                        payeeOf={payeeOf}
                        dueOf={dueDateOf}
                        invoiceNumber={sheetInvoiceNumber}
                        invoiceCompany={sheetInvoiceCompany}
                        onOpenInvoice={(id) => {
                          setDrawerBillId(null);
                          setDrawerInvoiceId(id);
                        }}
                        activeId={drawerBillId}
                        onOpen={(id) => {
                          setDrawerInvoiceId(null);
                          setDrawerBillId(id);
                        }}
                      />
                    )}

                    {tab === 'bills' && variant === 'c' && !(payments && layoutE) && (
                      <BillSheetTable
                        key={`${selectedFranchise.id}:${tab}`}
                        exportRef={tableExport}
                        loading={tableLoading}
                        flashBillIds={flashIds}
                        bills={sheetBills}
                        // Layout E: the accountant sees the same bills table as Home Office.
                        paymentView={payments && !layoutE ? 'franchise' : undefined}
                        franchiseName={franchiseName}
                        layoutE={layoutE}
                        feeless={isOther}
                        billNumberOf={layoutE ? qboNumberOf : undefined}
                        dueDateOf={layoutE || payments ? dueDateOf : undefined}
                        countBills={franchiseBills}
                        invoiceNumber={sheetInvoiceNumber}
                        invoiceCompany={sheetInvoiceCompany}
                        invoiceGross={grossOf}
                        invoiceRates={sheetInvoiceRates}
                        selectedIds={billSelectedIds}
                        onToggleSelect={toggleBillSelect}
                        onToggleSelectAll={toggleBillSelectAll}
                        onRowClick={(id) => {
                          setDrawerInvoiceId(null);
                          setDrawerBillId(id);
                        }}
                        onOpenInvoice={(id) => {
                          setDrawerBillId(null);
                          setDrawerInvoiceId(id);
                        }}
                        onApprove={canApprove ? setApproveBillId : undefined}
                        onEdit={layoutE && tab === 'bills' && canUpdateBill ? (id) => { setEditFromPanel(false); setEditBillId(id); } : undefined}
                        onMarkPaid={payments && canPay ? (id) => markPaid([id]) : undefined}
                        activeId={drawerBillId}
                      />
                    )}

                    {tab === 'bills' && variant === 'b' && (
                      <BillLedgerTable
                        key={selectedFranchise.id}
                        bills={franchiseBills}
                        invoiceNumber={invoiceNumberOf}
                        companyName={companyName}
                        selectedIds={billSelectedIds}
                        onToggleSelect={toggleBillSelect}
                        onToggleSelectAll={toggleBillSelectAll}
                        onRowClick={(id) => setDrawerBillId(id)}
                        onOpenGroup={(key) => setDrawerGroupKey(key)}
                        activeId={drawerBillId}
                        activeGroupKey={drawerGroupKey}
                        onMarkPaid={canPay ? markPaid : undefined}
                        invoiceGross={grossOf}
                      />
                    )}

                    {tab === 'bills' && variant === 'a' && (
                      <BillDataTable
                        bills={franchiseBills}
                        invoiceNumber={(id) => getInvoice(id)?.number ?? id}
                        companyName={companyName}
                        selectedIds={billSelectedIds}
                        onToggleSelect={toggleBillSelect}
                        onToggleSelectAll={toggleBillSelectAll}
                        onRowClick={(id) => setDrawerBillId(id)}
                        activeId={drawerBillId}
                        onSync={
                          canUpdateBill
                            ? (id) => {
                                syncBills([id]);
                                notify('Sync attempted');
                              }
                            : undefined
                        }
                        onResync={
                          canUpdateBill
                            ? (id) => {
                                const bill = bills.find((b) => b.id === id);
                                if (bill) setConfirm({ type: 'resync', bill });
                              }
                            : undefined
                        }
                        onDelete={
                          canDeleteBill
                            ? (id) => {
                                const bill = bills.find((b) => b.id === id);
                                if (bill) setConfirm({ type: 'delete', bill });
                              }
                            : undefined
                        }
                      />
                    )}

                    {tab === 'reports' && (
                      <Box sx={{ height: '100%', overflow: 'auto', minHeight: 0 }}>
                        <FranchiseTransactionReport
                          franchise={selectedFranchise}
                          invoices={franchiseInvoices.filter((i) => isInPeriod(i.invoiceDate, period))}
                          companyName={companyName}
                          onInvoiceClick={(id) => setDrawerInvoiceId(id)}
                          activeInvoiceId={drawerInvoiceId}
                          toolbarActions={<PeriodMenu value={period} onChange={setPeriod} />}
                        />
                      </Box>
                    )}
                  </Box>
                </>
              )}
            </Box>
          </Box>
        </WorkspaceBody>
      </WorkspaceShell>

      <InvoiceDocDrawer
        invoice={variant === 'c' ? drawerInvoiceShown ?? undefined : undefined}
        franchiseName={drawerInvoice ? franchiseName(drawerInvoice.franchiseId) : ''}
        companyName={drawerInvoice ? companyName(drawerInvoice.companyId) : ''}
        onClose={() => setDrawerInvoiceId(null)}
        canProcess={canProcessDrawer && canCreateBill}
        onProcess={() => {
          if (drawerInvoice) processIds([drawerInvoice.id]);
        }}
        onOpenBill={relatedBillForDrawer ? openRelatedBill : undefined}
        layoutE={layoutE}
        // "Other" invoices set their own rates here; franchise invoices follow the franchise.
        onRatesChange={drawerInvoice && canEditInvoice && isOtherFranchise(drawerInvoice.franchiseId) ? (rates) => setInvoiceRates(drawerInvoice.id, rates) : undefined}
      />

      <InvoiceDetailDrawer
        open={variant !== 'c' && !!drawerInvoice}
        onClose={() => setDrawerInvoiceId(null)}
        invoice={drawerInvoiceShown}
        franchiseName={drawerInvoice ? franchiseName(drawerInvoice.franchiseId) : ''}
        companyName={drawerInvoice ? companyName(drawerInvoice.companyId) : ''}
        breakdown={drawerBreakdown}
        canProcess={canProcessDrawer && canCreateBill}
        onProcess={() => {
          if (drawerInvoice) processIds([drawerInvoice.id]);
        }}
        onOpenBill={relatedBillForDrawer ? openRelatedBill : undefined}
      />

      <InvoiceLedgerDrawer
        group={drawerGroup}
        franchiseName={selectedFranchise?.name ?? ''}
        getInvoice={getInvoice}
        companyName={companyName}
        onClose={() => setDrawerGroupKey(null)}
        onOpenBill={(id) => setDrawerBillId(id)}
        onOpenInvoice={(id) => {
          setDrawerGroupKey(null);
          setTab('invoices');
          setDrawerInvoiceId(id);
        }}
        onMarkPaid={canPay ? markPaid : undefined}
      />

      <BillReviewDrawer
        bill={variant === 'c' ? drawerBill : undefined}
        displayId={drawerBill ? shownBillNumber(drawerBill) : ''}
        franchise={drawerBill ? franchiseOf(drawerBill.franchiseId) : undefined}
        onClose={() => setDrawerBillId(null)}
        franchiseName={franchiseName}
        companyName={companyName}
        getInvoice={getInvoiceShown}
        onOpenInvoice={(id) => {
          setDrawerBillId(null);
          setDrawerInvoiceId(id);
        }}
        onApprove={canApprove ? (b) => setApproveBillId(b.id) : undefined}
        // Accountant: reads and pays bills; no edit or delete, and an approved bill can be marked paid.
        onDelete={(payments && !layoutE) || !canDeleteBill ? undefined : (b) => setConfirm({ type: 'delete', bill: b })}
        onMarkPaid={payments && canPay ? (b) => markPaid([b.id]) : undefined}
        onEdit={
          layoutChoice === 'e' && canUpdateBill
            ? (b) => {
                setDrawerBillId(null);
                setEditFromPanel(true);
                setEditBillId(b.id);
              }
            : undefined
        }
        onPrev={reviewIndex > 0 ? () => setDrawerBillId(reviewOrder[reviewIndex - 1]) : undefined}
        onNext={reviewIndex >= 0 && reviewIndex < reviewOrder.length - 1 ? () => setDrawerBillId(reviewOrder[reviewIndex + 1]) : undefined}
        position={reviewIndex >= 0 ? `${reviewIndex + 1} of ${reviewOrder.length}` : undefined}
        layoutE={layoutChoice === 'e'}
      />

      <BillDetailDrawer
        bill={variant === 'c' ? undefined : drawerBill}
        displayId={ledger && drawerBill ? billNumber(drawerBill, invoiceNumberOf, variant === 'c' ? 'compact' : 'underscore') : undefined}
        onClose={() => setDrawerBillId(null)}
        franchiseName={franchiseName}
        companyName={companyName}
        getInvoice={getInvoiceShown}
        onOpenInvoice={(id) => {
          setDrawerBillId(null);
          setTab('invoices');
          setDrawerInvoiceId(id);
        }}
        onSync={
          canUpdateBill
            ? (b) => {
                syncBills([b.id]);
                notify('Sync attempted');
              }
            : undefined
        }
        onResync={canUpdateBill ? (b) => setConfirm({ type: 'resync', bill: b }) : undefined}
        onDelete={canDeleteBill ? (b) => setConfirm({ type: 'delete', bill: b }) : undefined}
        onApprove={variant === 'c' && canApprove ? (b) => setApproveBillId(b.id) : undefined}
      />

      <ApproveBillDialog
        bill={approveBill}
        displayId={approveBill ? shownBillNumber(approveBill) : ''}
        franchiseName={franchiseName}
        invoiceNumber={sheetInvoiceNumber}
        invoiceCompany={sheetInvoiceCompany}
        invoiceGross={grossOf}
        onClose={() => setApproveBillId(null)}
        onConfirm={(b) => {
          approveBills([b.id]);
          flashBills([b.id]);
          notify(`Bill ${shownBillNumber(b)} approved`);
        }}
      />

      <ApproveBillsDialog
        bills={bulkApproveIds ? bulkApproveIds.map((id) => bills.find((b) => b.id === id)).filter((b): b is NonNullable<typeof b> => !!b) : null}
        billNumber={shownBillNumber}
        franchiseName={franchiseName}
        companyName={companyName}
        onClose={() => setBulkApproveIds(null)}
        onConfirm={(ids) => {
          approveBills(ids);
          flashBills(ids);
          setBillSelectedIds(new Set());
          notify(`${ids.length} ${ids.length === 1 ? 'bill' : 'bills'} approved`);
        }}
      />

      <BulkActionBar
        selectedCount={bulkCount}
        label={`${tab === 'invoices' ? 'invoice' : 'bill'}${bulkCount === 1 ? '' : 's'} selected`}
        floating={layoutE}
        notice={
          tab === 'invoices' && selectNotice && noticeClosed !== selectNotice.message
            ? { ...selectNotice, onClose: () => setNoticeClosed(selectNotice.message) }
            : null
        }
        actions={
          payments && !layoutE && tab === 'invoices' ? null : tab === 'payments' || (payments && !layoutE) ? (
            <Box sx={{ display: 'flex', gap: 1 }}>
              {canApprove && (
                <Button variant="outlined" color="secondary" disabled={!approvableSelected.length} onClick={() => setBulkApproveIds(approvableSelected)}>
                  Approve
                </Button>
              )}
              {canPay && (
                <Button variant="contained" disabled={!payableSelected.length} onClick={() => markPaid(payableSelected)}>
                  Mark as paid
                </Button>
              )}
            </Box>
          ) : tab === 'bills' && variant === 'c' ? (
            !canApprove ? null : (
            <Button variant="contained" disabled={!approvableSelected.length} onClick={() => setBulkApproveIds(isPolishedLayout(layoutChoice) ? approvableSelected : [...billSelectedIds])}>
              Approve
            </Button>
            )
          ) : tab === 'bills' && ledger ? (
            !canPay ? null : (
            <Button variant="contained" disabled={!unpaidSelected.length} onClick={() => markPaid(unpaidSelected)}>
              Mark as paid
            </Button>
            )
          ) : tab === 'bills' ? (
            !canUpdateBill ? null : (
            <Button
              variant="contained"
              disabled={!syncable.length}
              onClick={() => {
                syncBills(syncable);
                setBillSelectedIds(new Set());
                notify(`Synced ${syncable.length} bill(s)`);
              }}
            >
              Sync selected
            </Button>
            )
          ) : !canCreateBill ? null : layoutE ? (
            // Layout E: one action; the confirmation that follows shows the bill before it is created.
            <Button variant="contained" onClick={() => setCombineIds([...invoiceSelectedIds])}>
              Create bill
            </Button>
          ) : (
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Tooltip title="One bill per invoice">
                <span>
                  <Button
                    variant="outlined"
                    color="secondary"
                    disabled={!invoiceSelectedIds.size}
                    onClick={() => processIds([...invoiceSelectedIds])}
                  >
                    Separate bills
                  </Button>
                </span>
              </Tooltip>
              <Tooltip title="One combined bill">
                <span>
                  <Button
                    variant="contained"
                    disabled={!invoiceSelectedIds.size}
                    onClick={() => setCreateBillIds([...invoiceSelectedIds])}
                  >
                    Create bill
                  </Button>
                </span>
              </Tooltip>
            </Box>
          )
        }
      />

      <Drawer
        anchor="right"
        open={!!createBillIds}
        onClose={() => setCreateBillIds(null)}
        PaperProps={{
          sx: {
            width: { xs: '100%', md: '50vw' },
            maxWidth: '100%',
            boxShadow: '-8px 0 24px rgba(16, 24, 40, 0.08)',
          },
        }}
      >
        <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
          <Box
            sx={{
              px: 2.5,
              py: 2,
              borderBottom: `1px solid ${colors.line}`,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              gap: 2,
            }}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>
                {selectedFranchise
                  ? layoutE
                    ? nextBillNumber(bills, billVendorCode(selectedFranchise.id, pageFranchises))
                    : nextBillId(bills, selectedFranchise.id, selectedFranchise.name)
                  : 'Bill'}
              </Typography>
            </Box>
            <Tooltip title="Close">
              <IconButton
                onClick={() => setCreateBillIds(null)}
                aria-label="Close"
                size="small"
                sx={{ width: 32, height: 32, border: `1px solid ${colors.line}`, borderRadius: '6px' }}
              >
                <CloseRounded fontSize="small" />
              </IconButton>
            </Tooltip>
          </Box>

          <Box sx={{ flex: 1, overflow: 'auto', px: 2.5, py: 2 }}>
            {createBillIds && createBillIds.length > createBillInvoices.length && (
              <Typography sx={{ fontSize: 12, color: colors.amber, mb: 1.5 }}>
                {createBillIds.length - createBillInvoices.length} selected invoice(s) are unpaid or already processed and
                won’t be included.
              </Typography>
            )}
            <Typography
              sx={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: colors.ink600, mb: 1 }}
            >
              Itemized invoices
            </Typography>
            <BillInvoiceItems
              invoices={layoutE ? createBillInvoices.map((i) => ({ ...i, number: invoiceNumberQbo(i.number) })) : createBillInvoices}
              companyName={companyName}
            />

            <Box sx={{ mt: 3, pt: 2, borderTop: `1px solid ${colors.line}`, display: 'grid', gap: 0.75, maxWidth: 360, ml: 'auto' }}>
              {[
                ['Gross', formatMoney(createBillSummary.totals.gross)],
                ['Royalty', `− ${formatMoney(createBillSummary.totals.royalty)}`],
                ['Territory fee', `− ${formatMoney(createBillSummary.totals.fees)}`],
              ].map(([k, v]) => (
                <Box key={k} sx={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <Typography sx={{ fontSize: 13, color: colors.ink600 }}>{k}</Typography>
                  <Typography sx={{ fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>{v}</Typography>
                </Box>
              ))}
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', pt: 1, borderTop: `1px solid ${colors.line}` }}>
                <Typography sx={{ fontSize: 13, fontWeight: 600 }}>Payout</Typography>
                <Typography sx={{ fontSize: 20, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                  {formatMoney(createBillSummary.totals.payable)}
                </Typography>
              </Box>
            </Box>
          </Box>

          <DrawerFooter onCancel={() => setCreateBillIds(null)}>
            <Button
              variant="contained"
              disabled={!createBillInvoices.length}
              onClick={() => {
                const { billIds, included, skipped } = processInvoicesCombined(createBillInvoices.map((i) => i.id));
                setCreateBillIds(null);
                setInvoiceSelectedIds(new Set());
                if (billIds.length) {
                  setTab('bills');
                  setDrawerInvoiceId(null);
                  setDrawerBillId(billIds[0]);
                  notify(`Created ${layoutE ? qboNumberOf({ id: billIds[0], franchiseId: selectedFranchiseId }) : billIds[0]} from ${included} invoice${included === 1 ? '' : 's'}${skipped ? ` · ${skipped} skipped` : ''}`);
                }
              }}
            >
              Create bill
            </Button>
          </DrawerFooter>
        </Box>
      </Drawer>

      {selectedFranchise && (
        <CreateBillPanel
          open={!!newBillInvoiceIds}
          onClose={() => setNewBillInvoiceIds(null)}
          franchise={selectedFranchise}
          invoices={franchiseInvoices}
          customers={companies.filter((c) => c.franchiseId === selectedFranchise.id).map((c) => ({ id: c.id, name: c.name }))}
          billNumber={nextBillNumber(bills, billVendorCode(selectedFranchise.id, pageFranchises))}
          initialInvoiceIds={newBillInvoiceIds ?? []}
          invoiceNumber={(inv) => invoiceNumberQbo(inv.number)}
          onSubmit={({ invoiceIds, billDate, qbo }) => {
            const { billId, skipped } = createBill({ franchiseId: selectedFranchise.id, invoiceIds, billDate, qbo });
            setNewBillInvoiceIds(null);
            setInvoiceSelectedIds(new Set());
            if (billId) {
              setTab('bills');
              setDrawerInvoiceId(null);
              setDrawerBillId(billId);
              notify(`Bill ${qboNumberOf({ id: billId, franchiseId: selectedFranchise.id })} created${skipped ? ` · ${skipped} invoice${skipped === 1 ? '' : 's'} skipped` : ''}`);
            }
          }}
        />
      )}

      {/* Edit bill: the bill panel's view C with Bill date, Payment due and the line items editable. */}
      {selectedFranchise && (
        <EditBillPanel
          open={!!editBill}
          bill={editBill}
          displayId={editBill ? qboNumberOf(editBill) : ''}
          franchise={editBill ? franchiseOf(editBill.franchiseId) : undefined}
          franchiseName={franchiseName}
          companyName={companyName}
          getInvoice={getInvoiceShown}
          onClose={() => {
            // Back to where Edit bill was opened: the bill panel, or the table.
            if (editFromPanel && editBillId) setDrawerBillId(editBillId);
            setEditBillId(null);
          }}
          onSave={(input) => {
            if (!editBill) return;
            updateBill(input);
            setEditBillId(null);
            // Back to the edited bill: its side panel opens, and its row in the table glows once.
            setDrawerInvoiceId(null);
            setDrawerBillId(editBill.id);
            flashBills([editBill.id]);
            notify(`Bill ${input.number || qboNumberOf(editBill)} updated`);
          }}
        />
      )}

      <CombineBillDialog
        open={!!combineIds}
        invoices={combineInvoices}
        skipped={(combineIds?.length ?? 0) - combineInvoices.length}
        billNumber={selectedFranchise ? nextBillNumber(bills, billVendorCode(selectedFranchise.id, pageFranchises)) : ''}
        onClose={() => setCombineIds(null)}
        onConfirm={() => combineIds && createBillFromSelection(combineIds)}
      />

      <ConfirmDialog
        open={bulkConfirm?.type === 'process'}
        title={`Process ${bulkConfirm?.ids.length ?? 0} paid invoices?`}
        description="Creates a bill for every paid, unprocessed invoice across all franchises using each invoice's royalty and territory fee."
        confirmLabel="Process all"
        onClose={() => setBulkConfirm(null)}
        onConfirm={() => {
          if (bulkConfirm) processIds(bulkConfirm.ids);
          setBulkConfirm(null);
        }}
      />

      <ConfirmDialog
        open={bulkConfirm?.type === 'sync'}
        title={`Sync ${bulkConfirm?.ids.length ?? 0} bills?`}
        description="Sends every pending or failed bill across all franchises to the accounting system."
        confirmLabel="Sync all"
        onClose={() => setBulkConfirm(null)}
        onConfirm={() => {
          if (bulkConfirm) {
            syncBills(bulkConfirm.ids);
            notify(`Synced ${bulkConfirm.ids.length} bill(s)`);
          }
          setBulkConfirm(null);
        }}
      />

      <ConfirmDialog
        open={confirm?.type === 'delete'}
        title="Delete this bill?"
        description="This removes the payable and marks the source invoice as unprocessed so you can recreate it. This cannot be undone."
        confirmLabel="Delete bill"
        destructive
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm?.bill) {
            deleteBill(confirm.bill.id);
            if (drawerBillId === confirm.bill.id) setDrawerBillId(null);
            notify('Bill deleted');
          }
        }}
      />

      <ConfirmDialog
        open={confirm?.type === 'resync'}
        title={confirm?.bill ? `Resync bill ${shownBillNumber(confirm.bill)}?` : 'Resync bill?'}
        description="This bill didn't reach QuickBooks last time. We'll send it again with its current details."
        confirmLabel="Resync"
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm?.bill) {
            resyncBill(confirm.bill.id);
            notify('Bill synced');
          }
        }}
      />
    </AppShell>
  );
}

/** Plain-text period switch above the layout B stat cards. */
function StatPeriodMenu({ value, onChange }: { value: StatPeriod; onChange: (p: StatPeriod) => void }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <ButtonBase
        onClick={(e) => setAnchor(e.currentTarget)}
        aria-haspopup="menu"
        sx={{ gap: 0.25, fontSize: 13, fontWeight: 600, color: colors.ink, borderRadius: `${radius.sm}px`, px: 0.5, ml: -0.5, py: 0.25 }}
      >
        {STAT_PERIOD_LABEL[value]}
        <KeyboardArrowDownRounded sx={{ fontSize: 18, color: colors.ink600 }} />
      </ButtonBase>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
        {STAT_PERIODS.map((p) => (
          <MenuItem
            key={p}
            selected={p === value}
            onClick={() => {
              onChange(p);
              setAnchor(null);
            }}
            sx={{ fontSize: 13 }}
          >
            {STAT_PERIOD_LABEL[p]}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
