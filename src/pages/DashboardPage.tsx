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
import { approvalAge, approvalGroups, attention, lastApproval, pipeline, readyToBillByFranchise } from '../utils/dashboard';
import { billNumber } from '../utils/ledger';
import { formatMoney } from '../utils/payable';
import { STAT_PERIOD_LABEL, type StatPeriod } from '../utils/period';
import { colors } from '../theme/tokens';

/**
 * Finance-officer home. The two jobs are reconciling payments (paid invoices → bills → payout)
 * and approving bills, so the page opens on the pipeline, then the approval queue, then exceptions.
 */
export default function DashboardPage() {
  const { invoices, bills, franchises, franchiseName, companyName, getInvoice, approveBills, profile } = useFas();
  // This month by default: a week that starts today would show empty money cells.
  const [period, setPeriod] = useState<StatPeriod>('month');
  const [approveIds, setApproveIds] = useState<string[] | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const flow = useMemo(() => pipeline(invoices, bills, period), [invoices, bills, period]);
  const groups = useMemo(() => approvalGroups(bills), [bills]);
  const age = useMemo(() => approvalAge(bills), [bills]);
  const issues = useMemo(() => attention(invoices, bills), [invoices, bills]);
  const toBill = useMemo(() => readyToBillByFranchise(invoices, franchises), [invoices, franchises]);

  const invoiceNumberOf = (id: string) => getInvoice(id)?.number ?? id;
  const approveBillsList = approveIds ? bills.filter((b) => approveIds.includes(b.id)) : null;
  const firstName = profile.name.split(' ')[0] || 'there';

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
                {subline.length
                  ? subline.flatMap((s, i) => (i ? [<span key={`sep${i}`}> · </span>, s] : [s]))
                  : 'Everything is reconciled and approved.'}
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexShrink: 0 }}>
              <StatPeriodSegments value={period} onChange={setPeriod} />
              <InvoicesPageActions
                hideActions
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
                onApprove={setApproveIds}
              />
            </GridCell>
            <GridCell flex={1} last sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <AttentionList
                items={[
                  { label: 'Failed QuickBooks syncs', value: issues.failedSyncs, to: '/bills?status=failed' },
                  { label: 'Customer invoices past due', value: issues.overdueCustomer, to: '/invoices?layout=d&tab=invoices' },
                  { label: 'Paid invoices unbilled over 14 days', value: issues.staleUnbilled, to: '/invoices?layout=d&tab=invoices' },
                  { label: 'Approved bills unpaid over 14 days', value: issues.staleApproved, to: '/invoices?layout=d&tab=bills' },
                ]}
              />
              <Box sx={{ borderTop: `1px solid ${colors.line}`, mx: -4, px: 4, pt: 3 }}>
                <ReadyToBillList rows={toBill.rows} upToDate={toBill.upToDate} franchiseName={franchiseName} />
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
