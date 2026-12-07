import { useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Snackbar from '@mui/material/Snackbar';
import Typography from '@mui/material/Typography';
import { AppShell } from '../components/layout/AppShell';
import { WorkspaceBody, WorkspaceShell } from '../components/ui/WorkspaceShell';
import { InvoicesPageActions } from '../components/fas';
import { ApproveBillsDialog } from '../components/fas/ApproveBillsDialog';
import { StatPeriodSegments } from '../components/fas/StatPeriodSegments';
import { GridCell, GridRow } from '../components/dashboard/HairlineGrid';
import { PipelineStrip } from '../components/dashboard/PipelineStrip';
import { ApprovalHero } from '../components/dashboard/ApprovalHero';
import { AttentionList, ReadyToBillList } from '../components/dashboard/SideLists';
import { useFas } from '../state/fasStore';
import { approvalAge, approvalGroups, attention, lastApproval, paymentAttention, paymentPipeline, pipeline, readyToBillByFranchise, unpaidByFranchise } from '../utils/dashboard';
import { billDueDate } from '../utils/qboBill';
import { useRole } from '../state/auth';
import { usePermissions } from '../state/permissions';
import type { Bill } from '../types/fas';
import { billNumber } from '../utils/ledger';
import { formatMoney } from '../utils/payable';
import { STAT_PERIOD_LABEL, type StatPeriod } from '../utils/period';
import { colors } from '../theme/tokens';

/**
 * Finance-officer home. The two jobs are reconciling payments (paid invoices → bills → payout)
 * and approving bills, so the page opens on the pipeline, then the approval queue, then exceptions.
 * The accountant (Scott) gets the same page about payments only: what awaits approval, is ready to pay,
 * is overdue and was paid out; payment exceptions; and unpaid bills by franchise. No invoice figures or links.
 */
export default function DashboardPage() {
  const { invoices, bills, franchises, franchiseName, companyName, getInvoice, approveBills, profile } = useFas();
  // This month by default: a week that starts today would show empty money cells.
  const [period, setPeriod] = useState<StatPeriod>('month');
  const [approveIds, setApproveIds] = useState<string[] | null>(null);
  const canApprove = usePermissions().can('bills.approval', 'update');
  const [toast, setToast] = useState<string | null>(null);

  const flow = useMemo(() => pipeline(invoices, bills, period), [invoices, bills, period]);
  const groups = useMemo(() => approvalGroups(bills), [bills]);
  const age = useMemo(() => approvalAge(bills), [bills]);
  const issues = useMemo(() => attention(invoices, bills), [invoices, bills]);
  const toBill = useMemo(() => readyToBillByFranchise(invoices, franchises), [invoices, franchises]);

  const invoiceNumberOf = (id: string) => getInvoice(id)?.number ?? id;
  const approveBillsList = approveIds ? bills.filter((b) => approveIds.includes(b.id)) : null;
  const firstName = profile.name.split(' ')[0] || 'there';

  const payments = useRole() === 'accountant';
  const dueOf = useMemo(() => {
    const byId = new Map(franchises.map((f) => [f.id, f]));
    return (b: Bill) => billDueDate(b, byId.get(b.franchiseId));
  }, [franchises]);
  const pay = useMemo(() => paymentPipeline(bills, period, dueOf), [bills, period, dueOf]);
  const payIssues = useMemo(() => paymentAttention(bills, dueOf), [bills, dueOf]);
  const unpaid = useMemo(() => unpaidByFranchise(bills, franchises, dueOf), [bills, franchises, dueOf]);
  const paySubline = [
    pay.overdue.count > 0 && (
      <span key="o">
        <strong>{formatMoney(pay.overdue.amount)}</strong> overdue across {pay.overdue.count} {pay.overdue.count === 1 ? 'bill' : 'bills'}
      </span>
    ),
    pay.readyToPay.count > 0 && (
      <span key="r">
        <strong>{formatMoney(pay.readyToPay.amount)}</strong> ready to pay
      </span>
    ),
    groups.length > 0 && (
      <span key="a">
        <strong>{groups.length} {groups.length === 1 ? 'franchise has' : 'franchises have'}</strong> bills to approve
      </span>
    ),
  ].filter(Boolean);

  const subline = [
    groups.length > 0 && (
      <span key="a">
        <strong>{groups.length} {groups.length === 1 ? 'franchise has' : 'franchises have'}</strong> bills to approve
      </span>
    ),
    flow.readyToBill.count > 0 && (
      <span key="b">
        <strong>{formatMoney(flow.readyToBill.amount)}</strong> ready to bill
      </span>
    ),
  ].filter(Boolean);

  return (
    <AppShell crumbs={[{ label: 'Dashboard' }]}>
      <WorkspaceShell>
        <WorkspaceBody>
          {/* Greeting band (payment-portal / Edge): what needs attention today, period on the right */}
          <Box
            component="header"
            sx={{
              display: 'flex',
              flexDirection: { xs: 'column', sm: 'row' },
              alignItems: { xs: 'flex-start', sm: 'center' },
              justifyContent: 'space-between',
              gap: 2,
              px: 4,
              py: 3,
              borderBottom: `1px solid ${colors.line}`,
              flexShrink: 0,
            }}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography component="h1" sx={{ fontSize: 22, fontWeight: 700, lineHeight: '30px', color: colors.ink }}>
                Hi {firstName}
              </Typography>
              <Typography sx={{ fontSize: 14, lineHeight: '20px', color: colors.ink700, mt: 0.25, '& strong': { color: colors.ink, fontWeight: 600 } }}>
                {payments
                  ? paySubline.length
                    ? paySubline.flatMap((s, i) => (i ? [<span key={`sep${i}`}> · </span>, s] : [s]))
                    : 'Every bill is approved and paid on time.'
                  : subline.length
                    ? subline.flatMap((s, i) => (i ? [<span key={`sep${i}`}> · </span>, s] : [s]))
                    : 'Everything is reconciled and approved.'}
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexShrink: 0 }}>
              <StatPeriodSegments value={period} onChange={setPeriod} />
              <InvoicesPageActions
                hideActions
                paymentsOnly={payments}
                franchises={franchises}
                invoices={invoices}
                bills={bills}
                franchiseName={franchiseName}
                companyName={companyName}
                onProcessAll={() => undefined}
                onSyncAll={() => undefined}
              />
            </Box>
          </Box>

          <PipelineStrip
            data={flow}
            rangeLabel={pay.rangeLabel}
            cells={
              payments
                ? [
                    { key: 'awaitingApproval', value: pay.awaitingApproval, label: 'Awaiting approval', dot: colors.purple, noun: ['bill', 'bills'], scope: 'open', onClick: () => document.getElementById('approvals')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) },
                    { key: 'readyToPay', value: pay.readyToPay, label: 'Ready to pay', dot: colors.blue, noun: ['bill', 'bills'], scope: 'open', to: '/invoices' },
                    { key: 'overdue', value: pay.overdue, label: 'Overdue', dot: colors.red, noun: ['bill', 'bills'], scope: 'open', to: '/invoices' },
                    { key: 'paidOut', value: pay.paidOut, label: 'Paid to franchises', dot: colors.green, noun: ['bill', 'bills'], scope: 'period' },
                  ]
                : undefined
            }
            periodLabel={period === 'all' ? 'all time' : STAT_PERIOD_LABEL[period].toLowerCase()}
            onShowApprovals={() => document.getElementById('approvals')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          />

          <GridRow sx={{ borderBottom: 'none', flex: 1 }}>
            <GridCell flex={1.7}>
              <ApprovalHero
                groups={groups}
                age={age}
                franchiseName={franchiseName}
                lastApprovedOn={lastApproval(bills)}
                onApprove={canApprove ? setApproveIds : undefined}
                viewAllTo={payments ? '/invoices' : undefined}
              />
            </GridCell>
            <GridCell flex={1} last sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <AttentionList
                items={payments ? [
                  { label: 'Failed QuickBooks syncs', value: payIssues.failedSyncs, to: '/invoices' },
                  { label: 'Overdue bills', value: payIssues.overdue, to: '/invoices' },
                  { label: 'Approved bills unpaid over 14 days', value: payIssues.staleApproved, to: '/invoices' },
                  { label: 'Bills awaiting approval over 14 days', value: payIssues.staleAwaiting, to: '/invoices' },
                ] : [
                  { label: 'Failed QuickBooks syncs', value: issues.failedSyncs, to: '/bills?status=failed' },
                  { label: 'Customer invoices past due', value: issues.overdueCustomer, to: '/invoices?layout=d&tab=invoices' },
                  { label: 'Paid invoices unbilled over 14 days', value: issues.staleUnbilled, to: '/invoices?layout=d&tab=invoices' },
                  { label: 'Approved bills unpaid over 14 days', value: issues.staleApproved, to: '/invoices?layout=d&tab=bills' },
                ]}
              />
              <Box sx={{ borderTop: `1px solid ${colors.line}`, mx: -4, px: 4, pt: 3 }}>
                {payments ? (
                  <ReadyToBillList
                    rows={unpaid.rows}
                    upToDate={unpaid.upToDate}
                    franchiseName={franchiseName}
                    title="Unpaid by franchise"
                    sub="Bills not yet paid to the franchise"
                    noun={['bill', 'bills']}
                    oldestLabel="oldest due"
                    emptyText="Every bill is paid."
                    upToDateLabel="paid up"
                    linkTo={(id) => `/invoices?franchise=${encodeURIComponent(id)}`}
                  />
                ) : (
                  <ReadyToBillList rows={toBill.rows} upToDate={toBill.upToDate} franchiseName={franchiseName} />
                )}
              </Box>
            </GridCell>
          </GridRow>
        </WorkspaceBody>
      </WorkspaceShell>

      <ApproveBillsDialog
        bills={approveBillsList}
        billNumber={(b) => billNumber(b, invoiceNumberOf, 'compact')}
        franchiseName={franchiseName}
        companyName={companyName}
        onConfirm={(ids) => {
          approveBills(ids);
          setApproveIds(null);
          setToast(`Approved ${ids.length} ${ids.length === 1 ? 'bill' : 'bills'}`);
        }}
        onClose={() => setApproveIds(null)}
      />

      <Snackbar open={!!toast} autoHideDuration={3000} onClose={() => setToast(null)} message={toast} />
    </AppShell>
  );
}
