import { useEffect, useState, type ReactNode } from 'react';
import { APP_TIME_ZONE } from '../utils/period';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import Switch from '@mui/material/Switch';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { AppShell } from '../components/layout/AppShell';
import { WorkspaceBody, WorkspaceHeader, WorkspaceShell } from '../components/ui/WorkspaceShell';
import { AuditLogList, DataTable, type DataColumn } from '../components/fas';
import { filterSelectProps } from '../components/fas/filterSelect';
import { BillScheduleCard } from '../components/fas/BillScheduleCard';
import { LineItemsPreset } from '../components/fas/LineItemsPreset';
import { EDITABLE_ROLE_IDS, PermissionMatrix, ROLES, RolesNav } from '../components/fas/RolePermissions';
import { TERMS_OPTIONS, accountOptions, billDueLabelFor, franchiseChart, ownVendor, vendorName, vendorOptions, type QboAccount } from '../utils/qboBill';
import { FranchiseConfigDrawer, type OverrideDraft } from '../components/fas/FranchiseConfigDrawer';
import { ConfirmDialog } from '../components/fas/ConfirmDialog';
import { FORM_FIELD_SX, READONLY_FIELD_SX, franchiseShare } from '../components/fas/formField';
import { useFas } from '../state/fasStore';
import { useRole } from '../state/auth';
import { usePermissions } from '../state/permissions';
import type { Franchise } from '../types/fas';
import { StatusChip } from '../components/ui/StatusChip';
import { colors, radius, shadows, motion } from '../theme/tokens';
import { polish } from '../theme/polish';
import Collapse from '@mui/material/Collapse';
import { LATENCY, useBusy } from '../utils/simulate';
import { useToast } from '../components/ui/Toast';

// Same tab metrics as the Invoices page; 2px underline (SoT, all reference repos).
const tabsSx = {
  minHeight: 0,
  borderBottom: 'none',
  '& .MuiTabs-flexContainer': { gap: 0.5 },
  '& .MuiTabs-indicator': { height: 2, borderRadius: 0, bgcolor: colors.green },
  '& .MuiTab-root': {
    minHeight: 0,
    minWidth: 0,
    px: 1.5,
    '&:first-of-type': { pl: 0 },
    pt: 1.75,
    pb: 1.5,
    fontSize: 14,
    fontWeight: 500,
    textTransform: 'none',
    color: colors.ink600,
    '&.Mui-selected': { color: colors.ink, fontWeight: 600 },
  },
} as const;

/** A secondary table value, in grey. */
const muted = (text: ReactNode) => <Typography component="span" sx={{ fontSize: 13, color: colors.ink600 }}>{text}</Typography>;

/** "15%" for a percentage rate, "$12.50" for a flat amount per invoice. */
const rateText = (value: number, type?: string) => (type === 'amount' ? `$${value.toFixed(2)}` : `${value}%`);

/** Two decimals, within 0 and the field's max. */
function clampRate(n: number, max: number) {
  if (Number.isNaN(n)) return 0;
  return Math.min(max, Math.max(0, Math.round(n * 100) / 100));
}

/**
 * Settings row: label with an optional description on the left, control on the right, a hairline under
 * every row but the last (Edge Harmonization rows, SoT §3).
 */
function Row({ label, children, hint, labelWidth = 220 }: { label: string; children: ReactNode; hint?: string; labelWidth?: number }) {
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', sm: `${labelWidth}px minmax(0, 1fr)` },
        alignItems: 'center',
        columnGap: 4,
        rowGap: 1,
        py: 2,
        minHeight: 64,
        boxSizing: 'border-box',
        borderBottom: `1px solid ${colors.line}`,
        '&:last-of-type': { borderBottom: 'none' },
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontSize: 14, fontWeight: 500, lineHeight: '20px', color: colors.ink800 }}>{label}</Typography>
        {hint && <Typography sx={{ fontSize: 13, lineHeight: '18px', color: colors.ink600, mt: 0.5 }}>{hint}</Typography>}
      </Box>
      <Box sx={{ minWidth: 0 }}>{children}</Box>
    </Box>
  );
}

/** 36px compact control height for settings (Edge preference pages, SoT §6). */
const fieldRootSx = { height: polish.control.md, fontSize: 14 };

/** Label over a 44px white number field, as in the franchise configuration's Billing terms; the unit is in the label. */
function DefaultsField({
  label,
  value,
  onChange,
  disabled,
  ariaLabel,
  max,
}: {
  /** Left out inside the billing terms table, where the row names the term. */
  label?: string;
  value: number;
  onChange: (n: number) => void;
  disabled?: boolean;
  ariaLabel: string;
  max: number;
}) {
  return (
    <Box sx={{ minWidth: 0 }}>
      {label && <Typography sx={{ fontSize: 14, fontWeight: 500, lineHeight: '20px', color: colors.ink600, mb: 0.75 }}>{label}</Typography>}
      <TextField
        fullWidth
        type="number"
        size="small"
        placeholder="E.g., 10"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(clampRate(Number(e.target.value), max))}
        slotProps={{ htmlInput: { min: 0, max, step: 'any', 'aria-label': ariaLabel } }}
        sx={FORM_FIELD_SX}
      />
    </Box>
  );
}

/** Franchise (%): read-only, worked out from the royalty and territory so the three make 100%. */
function FranchiseShareField({ royaltyPct, territoryPct, label, disabled }: { royaltyPct: number; territoryPct: number; label?: string; disabled?: boolean }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      {label && <Typography sx={{ fontSize: 14, fontWeight: 500, lineHeight: '20px', color: colors.ink600, mb: 0.75 }}>{label}</Typography>}
      <Tooltip title="100% minus royalty and territory" placement="top-start">
        <TextField
          fullWidth
          size="small"
          value={franchiseShare(royaltyPct, territoryPct)}
          disabled={disabled}
          slotProps={{ htmlInput: { readOnly: true, tabIndex: -1, 'aria-label': 'Franchise percent, worked out from royalty and territory' } }}
          sx={READONLY_FIELD_SX}
        />
      </Tooltip>
    </Box>
  );
}

type SectionKey = 'overrides' | 'defaults' | 'roles' | 'access' | 'audit' | 'qbo' | 'coa' | 'none';

/** Top tabs group the settings; each tab has its own left-hand section list. */
const NAV: { label: string; items: { key: SectionKey; label: string; description: string }[] }[] = [
  {
    label: 'Configuration',
    items: [
      { key: 'defaults', label: 'Global', description: 'Configure the default billing terms, bill items and bill schedule for all franchises.' },
      { key: 'overrides', label: 'Franchises', description: '' },
    ],
  },
  {
    label: 'Roles & permissions',
    items: [{ key: 'roles', label: 'Roles & permissions', description: '' }],
  },
  {
    label: 'Audit log',
    items: [{ key: 'audit', label: 'Activity', description: 'Review the history of changes to billing settings, profile and access.' }],
  },
];

function ReadOnlyNote() {
  return (
    <Alert severity="info" sx={{ mb: 1.5 }}>
      You have view-only access to billing settings. Contact an administrator to request edit access.
    </Alert>
  );
}


export default function SettingsPage() {
  const {
    feeDefaults,
    setFeeDefaults,
    billSchedule,
    setBillSchedule,
    lastScheduledRun,
    runScheduledBills,
    defaultPresetLines,
    setDefaultPresetLines,
    feeOverrides,
    upsertFeeOverride,
    setFranchiseBillDue,
    defaultBillDueDays,
    setDefaultBillDueDays,
    setFranchiseVendor,
    franchises,
    audit,
    settingsAccess,
    setSettingsAccess,
    isAdmin,
    setIsAdmin,
    rolePermissions,
    setRolePermissions,
    qbo,
    setQboConnected,
    syncQbo,
    bills,
  } = useFas();

  const [tab, setTab] = useState(0);
  const [section, setSection] = useState<SectionKey>('defaults');
  const [franchiseFilter, setFranchiseFilter] = useState('');
  const [defaults, setDefaults] = useState(feeDefaults);
  const [dueDaysDraft, setDueDaysDraft] = useState(defaultBillDueDays);
  const [schedule, setSchedule] = useState(billSchedule);
  const [presetDraft, setPresetDraft] = useState(defaultPresetLines);
  const [roleId, setRoleId] = useState(EDITABLE_ROLE_IDS[0]);
  const [rolesDraft, setRolesDraft] = useState(rolePermissions);
  const [drawer, setDrawer] = useState<OverrideDraft | null>(null);
  const notify = useToast();
  // The accountant role (Scott) only reads billing settings, whatever the access setting says.
  const accountant = useRole() === 'accountant';
  // Settings → Roles & permissions decide what this account can change; "View only" access (Account → Access)
  // still holds every billing setting read-only on top of that.
  const { can, roleId: viewerRole } = usePermissions();
  const viewOnly = settingsAccess === 'read';
  const canGlobal = can('settings.global', 'update') && !viewOnly;
  const canSchedule = can('settings.schedule', 'update') && !viewOnly;
  const canFranchises = can('settings.franchises', 'update') && !viewOnly;
  const sectionOpen = (key: SectionKey) =>
    key === 'defaults' ? can('settings.global') || can('settings.schedule') : key === 'overrides' ? can('settings.franchises') : key === 'roles' ? can('settings.access') && !accountant : key === 'audit' ? can('audit') : key === 'qbo' || key === 'coa' ? can('settings.global') : true;
  const nav = NAV.map((g) => ({ ...g, items: g.items.filter((i) => sectionOpen(i.key)) })).filter((g) => g.items.length);
  /** Administrator access as shown: never for the accountant. */
  const admin = isAdmin && !accountant;

  const franchiseName = (id: string) => franchises.find((f) => f.id === id)?.name ?? id;
  const overriddenIds = new Set(feeOverrides.map((o) => o.franchiseId));
  const scheduleDirty = JSON.stringify(schedule) !== JSON.stringify(billSchedule);
  const presetDirty = JSON.stringify(presetDraft) !== JSON.stringify(defaultPresetLines);
  const ratesDirty =
    defaults.royaltyPct !== feeDefaults.royaltyPct ||
    defaults.feePct !== feeDefaults.feePct ||
    (defaults.serviceFeePct ?? 0) !== (feeDefaults.serviceFeePct ?? 0);
  const dueDaysDirty = dueDaysDraft !== defaultBillDueDays;
  const defaultsDirty = ratesDirty || dueDaysDirty || scheduleDirty || presetDirty;
  const defaultsTooHigh = defaults.royaltyPct + defaults.feePct > 100;
  const role = ROLES.find((r) => r.id === roleId) ?? ROLES[0];
  const rolesDirty = JSON.stringify(rolesDraft) !== JSON.stringify(rolePermissions);
  /**
   * Who can change which role: Home Office sets the Accountant's permissions; the Accountant can't change Home
   * Office's. The Administrator can change both.
   */
  const rolesReadOnly =
    viewerRole === 'administrator'
      ? false
      : roleId === 'accountant'
        ? !(viewerRole === 'home-officer' || can('settings.access', 'update'))
        : true;

  /** A franchise's own configuration: its franchise-level override if it has one, else its rates as they stand. */
  const configOf = (f: Franchise): OverrideDraft => {
    const o = feeOverrides.find((x) => x.franchiseId === f.id && !x.territory) ?? feeOverrides.find((x) => x.franchiseId === f.id);
    return o
      ? { ...o }
      : { franchiseId: f.id, royaltyPct: f.royaltyPct ?? feeDefaults.royaltyPct, feePct: f.feePct ?? feeDefaults.feePct, serviceFeePct: f.serviceFeePct ?? 0 };
  };
  const ratesOf = (f: Franchise) => configOf(f);
  /** The franchise's share (100% less royalty and territory); none when either rate is a flat amount. */
  const shareOf = (f: Franchise) => {
    const r = ratesOf(f);
    return r.royaltyType === 'amount' || r.feeType === 'amount' ? null : franchiseShare(r.royaltyPct, r.feePct);
  };

  // Every franchise is listed; each one's configuration is edited, never added or removed here.
  const franchiseColumns: DataColumn<Franchise>[] = [
    {
      key: 'franchise',
      label: 'Franchise',
      value: (f) => f.name,
      render: (f) => <Typography sx={{ fontSize: 13, fontWeight: 600, color: colors.ink }}>{f.name}</Typography>,
    },
    // The franchise name leads in bold; the other columns read in grey.
    { key: 'vendor', label: 'Vendor (Franchise)', value: (f) => vendorName(f), render: (f) => muted(vendorName(f)) },
    { key: 'location', label: 'Location', value: (f) => f.territory || '—', render: (f) => muted(f.territory || '—') },
    { key: 'royalty', label: 'Royalty', align: 'right', value: (f) => ratesOf(f).royaltyPct, render: (f) => muted(rateText(ratesOf(f).royaltyPct, ratesOf(f).royaltyType)) },
    { key: 'territory', label: 'Territory', align: 'right', value: (f) => ratesOf(f).feePct, render: (f) => muted(rateText(ratesOf(f).feePct, ratesOf(f).feeType)) },
    { key: 'franchiseShare', label: 'Payout', align: 'right', value: (f) => shareOf(f) ?? '', render: (f) => muted(shareOf(f) === null ? '—' : `${shareOf(f)}%`) },
    {
      key: 'source',
      label: 'Config',
      value: (f) => (overriddenIds.has(f.id) ? 'Overridden' : 'Global'),
      render: (f) => <StatusChip tone={overriddenIds.has(f.id) ? 'info' : 'neutral'} label={overriddenIds.has(f.id) ? 'Overridden' : 'Global'} />,
    },
  ];

  type CoaRow = { franchise: Franchise; parent: QboAccount; account: QboAccount; sub: string };
  const coaRows: CoaRow[] = franchises.flatMap((f) => franchiseChart(f).map((c) => ({ franchise: f, ...c })));
  const coaColumns: DataColumn<CoaRow>[] = [
    { key: 'franchise', label: 'Franchise', value: (r) => r.franchise.name, render: (r) => <Typography sx={{ fontSize: 13, fontWeight: 600, color: colors.ink }}>{r.franchise.name}</Typography> },
    { key: 'code', label: 'Number', value: (r) => r.parent.code, render: (r) => muted(r.parent.code) },
    { key: 'parent', label: 'Parent account', value: (r) => r.parent.name, render: (r) => muted(r.parent.name) },
    { key: 'sub', label: 'Sub-account', value: (r) => r.sub, render: (r) => <Typography sx={{ fontSize: 13, color: colors.ink }}>{r.sub}</Typography> },
  ];
  const waitingBills = bills.filter((b) => b.status === 'pending' || b.status === 'failed').length;
  const syncedAt = qbo.lastSync ? new Date(qbo.lastSync).toLocaleString('en-US', { timeZone: APP_TIME_ZONE, month: '2-digit', day: '2-digit', year: '2-digit', hour: 'numeric', minute: '2-digit' }) : '—';

  const franchiseOptions = Object.fromEntries([['', 'All'], ...franchises.map((f) => [f.id, f.name])]) as Record<string, string>;
  const visibleFranchises = franchiseFilter ? franchises.filter((f) => f.id === franchiseFilter) : franchises;

  const tabIndex = Math.min(tab, nav.length - 1);
  // A role with no settings sections (the franchise owner) gets an empty page rather than an error.
  const group = nav[tabIndex] ?? { label: '', items: [] };
  const activeItem = group.items.find((i) => i.key === section) ?? group.items[0] ?? { key: 'none' as SectionKey, label: '', description: '' };

  /**
   * Unsaved changes: a bar sticks to the bottom of the page with Reset and Save, and only shows once the open section
   * has a change to keep.
   */
  const saveBar: null | { onReset: () => void; onSave: () => void; saveDisabled?: boolean } =
    activeItem.key === 'defaults' && (canGlobal || canSchedule) && defaultsDirty
      ? {
          onReset: () => {
            setDefaults(feeDefaults);
            setDueDaysDraft(defaultBillDueDays);
            setSchedule(billSchedule);
            setPresetDraft(defaultPresetLines);
          },
          saveDisabled: canGlobal && defaultsTooHigh,
          onSave: () => {
            // There is no service fee: the franchise keeps what royalty and territory leave.
            if (canGlobal && ratesDirty) setFeeDefaults({ ...defaults, serviceFeePct: 0 });
            if (canGlobal && dueDaysDirty) setDefaultBillDueDays(dueDaysDraft);
            if (canSchedule && scheduleDirty) setBillSchedule(schedule);
            if (canGlobal && presetDirty) setDefaultPresetLines(presetDraft);
            notify('Global settings saved');
          },
        }
      : activeItem.key === 'roles' && !rolesReadOnly && rolesDirty
        ? {
            onReset: () => setRolesDraft(rolePermissions),
            onSave: () => {
              setRolePermissions(rolesDraft);
              notify('Roles & permissions saved');
            },
          }
        : null;

  // Switching tab or section with unsaved changes asks first; reloading or closing the page warns too.
  const [pendingNav, setPendingNav] = useState<null | (() => void)>(null);
  const guard = (go: () => void) => (saveBar ? setPendingNav(() => go) : go());
  const hasUnsaved = !!saveBar;
  useEffect(() => {
    if (!hasUnsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasUnsaved]);

  const { busy, run } = useBusy();
  // While it slides away there's nothing left to save, so its buttons do nothing.
  const shownBar = saveBar ?? { onReset: () => undefined, onSave: () => undefined, saveDisabled: false };

  return (
    <AppShell crumbs={[{ label: 'Settings' }]}>
      <WorkspaceShell>
        {nav.length === 1 ? (
          <WorkspaceHeader gutter={4} title={group.label} />
        ) : (
        <Box sx={{ px: { xs: 2, md: 4 }, borderBottom: `1px solid ${colors.line}`, flexShrink: 0, bgcolor: colors.paper }}>
          <Tabs
            value={tabIndex}
            onChange={(_, v: number) =>
              guard(() => {
                setTab(v);
                setSection(nav[v].items[0].key);
              })
            }
            variant="scrollable"
            scrollButtons={false}
            sx={tabsSx}
          >
            {nav.map((g) => (
              <Tab key={g.label} label={g.label} disableRipple />
            ))}
          </Tabs>
        </Box>
        )}

        <WorkspaceBody>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '220px minmax(0, 1fr)' },
              // 220px nav, 32px gap; content runs to the page edge (32px gutter) so tables use the full width.
              columnGap: 4,
              rowGap: 2,
              px: { xs: 2, md: 4 },
              py: 3,
              alignItems: 'start',
            }}
          >
            {/* Section sub-navigation; Roles & permissions lists the roles instead. */}
            {activeItem.key === 'roles' ? (
              <Box sx={{ position: { md: 'sticky' }, top: { md: 0 } }}>
                <RolesNav
                  roleId={roleId}
                  onRole={setRoleId}
                />
              </Box>
            ) : (
            <Box
              component="nav"
              aria-label={`${group.label} sections`}
              sx={{
                display: 'flex',
                flexDirection: { xs: 'row', md: 'column' },
                gap: 0.5,
                overflowX: { xs: 'auto', md: 'visible' },
                position: { md: 'sticky' },
                top: { md: 0 },
              }}
            >
              {group.items.map((item) => {
                const active = item.key === activeItem.key;
                return (
                  <Box
                    key={item.key}
                    component="button"
                    type="button"
                    onClick={() => item.key !== activeItem.key && guard(() => setSection(item.key))}
                    aria-current={active ? 'page' : undefined}
                    sx={{
                      all: 'unset',
                      boxSizing: 'border-box',
                      cursor: 'pointer',
                      flexShrink: 0,
                      display: 'flex',
                      alignItems: 'center',
                      minHeight: 40,
                      px: 1.75,
                      py: 1,
                      borderRadius: `${radius.md}px`,
                      fontSize: 14,
                      lineHeight: '20px',
                      fontWeight: active ? 600 : 500,
                      // Solid green with white text, like the Roles & permissions lists.
                      color: active ? colors.paper : polish.headText,
                      bgcolor: active ? colors.green : 'transparent',
                      whiteSpace: 'nowrap',
                      transition: 'background-color 120ms, color 120ms',
                      '&:hover': { bgcolor: active ? colors.green : colors.surface, color: active ? colors.paper : colors.ink },
                      '&:focus-visible': { boxShadow: shadows.focusRing },
                    }}
                  >
                    {item.label}
                  </Box>
                );
              })}
            </Box>
            )}

            {/* Section content */}
            <Box sx={{ minWidth: 0 }}>
              {/* Section header: 16/700 title and description, no rule underneath. */}
              <Box
                sx={{
                  pb: 1,
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: 3,
                }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography component="h2" sx={{ fontSize: 16, fontWeight: 700, lineHeight: '24px', color: colors.ink }}>
                    {activeItem.label}
                  </Typography>
                  <Typography sx={{ fontSize: 14, lineHeight: '20px', color: colors.ink600, mt: 0.5 }}>
                    {activeItem.key === 'overrides'
                      ? 'Configure billing terms and bill items for each franchise, or override the Global settings.'
                      : activeItem.key === 'roles'
                        ? `Specify what the ${role.label} role can do in each module. Changes apply to everyone with this role${role.scope === 'franchise' ? ', in every franchise' : ''}.`
                        : activeItem.description}
                  </Typography>
                </Box>
              </Box>

              {activeItem.key === 'overrides' && (
                <Box sx={{ pt: 1 }}>
                  {!canFranchises && <ReadOnlyNote />}
                  <DataTable
                    noun={['franchise', 'franchises']}
                    columns={franchiseColumns}
                    rows={visibleFranchises}
                    rowKey={(f) => f.id}
                    exportName="franchise-configuration.csv"
                    emptyText="No franchises."
                    onRowClick={canFranchises ? (f) => setDrawer(configOf(f)) : undefined}
                    rowArrow
                    hideCustomize
                    insetX={0}
                    filters={
                      <TextField
                        select
                        size="small"
                        value={franchiseFilter}
                        onChange={(e) => setFranchiseFilter(e.target.value)}
                        {...filterSelectProps('Franchise', franchiseFilter, franchiseOptions, 220, polish.control.md)}
                      >
                        {Object.entries(franchiseOptions).map(([v, l]) => (
                          <MenuItem key={v} value={v}>
                            {v === '' ? 'All franchises' : l}
                          </MenuItem>
                        ))}
                      </TextField>
                    }
                  />
                </Box>
              )}

              {activeItem.key === 'defaults' && (
                <Box sx={{ pt: 1 }}>
                  {!canGlobal && !canSchedule && <ReadOnlyNote />}
                  {/* Billing terms: the franchise configuration's grey card, without payment terms. */}
                  <Box sx={{ mt: 2, bgcolor: colors.surface, borderRadius: '12px', px: 2.5, pt: 2.25, pb: 2.5 }}>
                    <Typography component="h3" sx={{ fontSize: 16, fontWeight: 700, lineHeight: '24px', color: colors.ink }}>
                      Billing terms
                    </Typography>
                    <Typography sx={{ mt: 0.25, fontSize: 13, color: colors.ink600 }}>
                      Applied to all new bills for franchises that have not been overridden.
                    </Typography>
                    <Box sx={{ mt: 2, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' }, columnGap: 2, rowGap: 2 }}>
                      <DefaultsField label="Royalty (%)" ariaLabel="Default royalty percent" max={100} value={defaults.royaltyPct} disabled={!canGlobal} onChange={(royaltyPct) => setDefaults((d) => ({ ...d, royaltyPct }))} />
                      <DefaultsField label="Territory (%)" ariaLabel="Default territory percent" max={100} value={defaults.feePct} disabled={!canGlobal} onChange={(feePct) => setDefaults((d) => ({ ...d, feePct }))} />
                      {/* Franchise: what royalty and territory leave, so the three always make 100%. */}
                      <FranchiseShareField label="Franchise (%)" royaltyPct={defaults.royaltyPct} territoryPct={defaults.feePct} disabled={!canGlobal} />
                      {/* Payout terms: the days, worded from the bill date. Sets each bill's due date. */}
                      <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontSize: 14, fontWeight: 500, lineHeight: '20px', color: colors.ink600, mb: 0.75 }}>Payout terms</Typography>
                        <TextField
                          select
                          fullWidth
                          size="small"
                          value={String(dueDaysDraft)}
                          disabled={!canGlobal}
                          onChange={(e) => setDueDaysDraft(Number(e.target.value))}
                          slotProps={{ select: { SelectDisplayProps: { 'aria-label': 'Default bill due date' } } }}
                          sx={FORM_FIELD_SX}
                        >
                          {TERMS_OPTIONS.map((d) => (
                            <MenuItem key={d} value={String(d)} sx={{ fontSize: 13 }}>
                              {billDueLabelFor(d)}
                            </MenuItem>
                          ))}
                        </TextField>
                      </Box>
                    </Box>
                    {defaultsTooHigh && (
                      <Typography sx={{ mt: 1, fontSize: 12, color: colors.red }}>The royalty and territory percentages together cannot exceed 100%.</Typography>
                    )}
                    <LineItemsPreset lines={presetDraft} onChange={setPresetDraft} accounts={accountOptions()} disabled={!canGlobal} />
                  </Box>
                  <BillScheduleCard
                    value={schedule}
                    onChange={setSchedule}
                    disabled={!canSchedule}
                    lastRun={lastScheduledRun}
                    description="Automatically creates one bill per franchise for all paid, unbilled invoices."
                    onRunNow={!canSchedule || !can('bills.records', 'create') ? undefined : () => {
                      const { created, included } = runScheduledBills();
                      notify(created ? `Created ${created} ${created === 1 ? 'bill' : 'bills'} from ${included} remaining ${included === 1 ? 'invoice' : 'invoices'}` : 'No remaining invoices to bill', { variant: created ? 'success' : 'error' });
                    }}
                  />
                </Box>
              )}

              {activeItem.key === 'roles' && (
                <Box sx={{ pt: 2.5 }}>
                  {rolesReadOnly && (
                    <Alert severity="info" sx={{ mb: 1.5 }}>
                      Only administrators can change roles and permissions.
                    </Alert>
                  )}
                  <PermissionMatrix
                    value={rolesDraft[role.id] ?? {}}
                    onChange={(next) => setRolesDraft((d) => ({ ...d, [role.id]: next }))}
                    disabled={rolesReadOnly}
                  />
                </Box>
              )}


              {activeItem.key === 'access' && (
                <Box sx={{ pt: 1 }}>
                  {!admin && (
                    <Alert severity="warning" sx={{ mb: 2 }}>
                      {accountant
                        ? 'Your access level is assigned by an administrator. Accountants have view-only access to billing settings.'
                        : 'Only administrators can change access levels. Turn on Administrator below to simulate administrator access in this prototype.'}
                    </Alert>
                  )}
                  <Row label="Administrator" hint="Simulates administrator access in this prototype.">
                    <Tooltip title={accountant ? 'Assigned by an administrator' : isAdmin ? 'Turn off administrator access' : 'Turn on administrator access'}>
                      <Switch
                        checked={admin}
                        disabled={accountant}
                        onChange={(_, v) => setIsAdmin(v)}
                        slotProps={{ input: { 'aria-label': 'Administrator access' } }}
                      />
                    </Tooltip>
                  </Row>
                  <Row
                    label="Billing settings access"
                    hint="View-only users can view billing settings but cannot edit franchise configurations or Global settings."
                  >
                    <TextField
                      select
                      size="small"
                      value={settingsAccess}
                      disabled={!admin}
                      onChange={(e) => {
                        setSettingsAccess(e.target.value as 'read' | 'write');
                        notify('Access updated');
                      }}
                      slotProps={{ htmlInput: { 'aria-label': 'Billing settings access' } }}
                      sx={{ width: 200, '& .MuiOutlinedInput-root': fieldRootSx }}
                    >
                      <MenuItem value="write">Edit</MenuItem>
                      <MenuItem value="read">View only</MenuItem>
                    </TextField>
                  </Row>
                </Box>
              )}

              {activeItem.key === 'qbo' && (
                <Box sx={{ pt: 1 }}>
                  {!canGlobal && <ReadOnlyNote />}
                  <Row label="Company">
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                      <Typography sx={{ fontSize: 14, fontWeight: 600, color: colors.ink }}>{qbo.company}</Typography>
                      <StatusChip tone={qbo.connected ? 'success' : 'neutral'} label={qbo.connected ? 'Connected' : 'Not connected'} />
                      <Button
                        variant="outlined"
                        color="secondary"
                        disabled={!canGlobal}
                        onClick={() => {
                          setQboConnected(!qbo.connected);
                          notify(qbo.connected ? 'QuickBooks disconnected' : 'QuickBooks connected');
                        }}
                        sx={{ ml: 'auto' }}
                      >
                        {qbo.connected ? 'Disconnect' : 'Connect'}
                      </Button>
                    </Box>
                  </Row>
                  <Row label="Last sync">
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                      <Typography sx={{ fontSize: 14, color: colors.ink }}>{syncedAt}</Typography>
                      <StatusChip tone={waitingBills ? 'warning' : 'neutral'} label={`${waitingBills} ${waitingBills === 1 ? 'bill' : 'bills'} waiting`} />
                      <Button
                        variant="contained"
                        disabled={!canGlobal || !qbo.connected || busy === 'sync'}
                        loading={busy === 'sync'}
                        onClick={() =>
                          run('sync', LATENCY.save, () => {
                            const { sent } = syncQbo();
                            notify(`Synced ${sent} ${sent === 1 ? 'bill' : 'bills'} with QuickBooks`);
                          })
                        }
                        sx={{ ml: 'auto' }}
                      >
                        Sync now
                      </Button>
                    </Box>
                  </Row>
                </Box>
              )}

              {activeItem.key === 'coa' && (
                <Box sx={{ pt: 1 }}>
                  <DataTable
                    noun={['account', 'accounts']}
                    columns={coaColumns}
                    rows={coaRows}
                    rowKey={(r) => `${r.franchise.id}:${r.parent.code}`}
                    exportName="chart-of-accounts.csv"
                    emptyText="No accounts."
                  />
                </Box>
              )}

              {activeItem.key === 'audit' && (
                <Box sx={{ pt: 1 }}>
                  <AuditLogList entries={audit} />
                </Box>
              )}
            </Box>
          </Box>
        </WorkspaceBody>

        {/* Sticky save bar: pinned under the scrolling content while the open section has unsaved changes. */}
        {/* Slides up when there are changes and back down once they're saved or reset. */}
        <Collapse in={!!saveBar} timeout={{ enter: motion.panel, exit: 170 }} unmountOnExit sx={{ flexShrink: 0 }}>
          <Box
            role="region"
            aria-label="Unsaved changes"
            sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 2, px: { xs: 2, md: 4 }, py: 1.5, borderTop: `1px solid ${colors.line}`, bgcolor: colors.paper, boxShadow: '0 -4px 12px rgba(16, 24, 40, 0.04)' }}
          >
            <Box sx={{ display: 'flex', gap: 1.5 }}>
              <Button variant="outlined" color="secondary" onClick={shownBar.onReset} disabled={busy === 'save'}>
                Reset
              </Button>
              <Button variant="contained" disabled={shownBar.saveDisabled} loading={busy === 'save'} onClick={() => run('save', LATENCY.save, shownBar.onSave)}>
                Save changes
              </Button>
            </Box>
          </Box>
        </Collapse>
      </WorkspaceShell>

      <ConfirmDialog
        open={!!pendingNav}
        title="Discard changes?"
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        destructive
        onClose={() => setPendingNav(null)}
        onConfirm={() => {
          saveBar?.onReset();
          pendingNav?.();
        }}
      />
      <FranchiseConfigDrawer
        draft={drawer}
        onChange={setDrawer}
        onClose={() => setDrawer(null)}
        onSave={(d) => {
          const { billDueDays: dueDays, vendorCode: code, ...override } = d;
          upsertFeeOverride({ ...override, territory: override.territory || undefined });
          if (dueDays !== undefined) setFranchiseBillDue(d.franchiseId, dueDays);
          const f = franchises.find((x) => x.id === d.franchiseId);
          if (f && code !== undefined) {
            // The franchise's own vendor clears the choice; another franchise's vendor is kept on it.
            setFranchiseVendor(f.id, code === ownVendor(f).code ? undefined : vendorOptions(franchises).find((v) => v.code === code));
          }
          notify(`${franchiseName(d.franchiseId)} configuration saved`);
          setDrawer(null);
        }}
        franchises={franchises}
      />
    </AppShell>
  );
}
