import { useState, type ReactNode } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import Snackbar from '@mui/material/Snackbar';
import Switch from '@mui/material/Switch';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { AppShell } from '../components/layout/AppShell';
import { WorkspaceBody, WorkspaceShell } from '../components/ui/WorkspaceShell';
import { AuditLogList, DataTable, type DataColumn } from '../components/fas';
import { filterSelectProps } from '../components/fas/filterSelect';
import { BillScheduleCard } from '../components/fas/BillScheduleCard';
import { LineItemsPreset } from '../components/fas/LineItemsPreset';
import { accountOptions, ownVendor, vendorName, vendorOptions } from '../utils/qboBill';
import { FranchiseConfigDrawer, type OverrideDraft } from '../components/fas/FranchiseConfigDrawer';
import { FORM_FIELD_SX } from '../components/fas/formField';
import { useFas } from '../state/fasStore';
import { useAuth, useRole } from '../state/auth';
import type { Franchise } from '../types/fas';
import { StatusChip } from '../components/ui/StatusChip';
import { colors, radius, shadows } from '../theme/tokens';
import { polish } from '../theme/polish';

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
  label: string;
  value: number;
  onChange: (n: number) => void;
  disabled?: boolean;
  ariaLabel: string;
  max: number;
}) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography sx={{ fontSize: 14, fontWeight: 500, lineHeight: '20px', color: colors.ink600, mb: 0.75 }}>{label}</Typography>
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

const textFieldSx = { width: '100%', maxWidth: 360, '& .MuiOutlinedInput-root': fieldRootSx };

type SectionKey = 'overrides' | 'defaults' | 'profile' | 'access' | 'audit';

/** Top tabs group the settings; each tab has its own left-hand section list. */
const NAV: { label: string; items: { key: SectionKey; label: string; description: string }[] }[] = [
  {
    label: 'Configuration',
    items: [
      { key: 'defaults', label: 'Global', description: 'Configure the default billing terms, line items and bill schedule for all franchises. Franchises inherit these settings unless they are overridden.' },
      { key: 'overrides', label: 'Franchises', description: '' },
    ],
  },
  {
    label: 'Account',
    items: [
      { key: 'profile', label: 'Profile', description: 'Manage your name and email address. These details appear on audit entries and exported reports.' },
      { key: 'access', label: 'Access', description: 'Manage who can view and edit billing settings.' },
    ],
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
    setFranchiseTerms,
    setFranchiseVendor,
    franchises,
    audit,
    profile,
    setProfile,
    settingsAccess,
    setSettingsAccess,
    isAdmin,
    setIsAdmin,
  } = useFas();

  const [tab, setTab] = useState(0);
  const [section, setSection] = useState<SectionKey>('defaults');
  const [franchiseFilter, setFranchiseFilter] = useState('');
  const [defaults, setDefaults] = useState(feeDefaults);
  const [schedule, setSchedule] = useState(billSchedule);
  const [presetDraft, setPresetDraft] = useState(defaultPresetLines);
  const [profileDraft, setProfileDraft] = useState(profile);
  const [drawer, setDrawer] = useState<OverrideDraft | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  // The accountant role (Scott) only reads billing settings, whatever the access setting says.
  const accountant = useRole() === 'accountant';
  const { session } = useAuth();
  const readOnly = accountant || settingsAccess === 'read';
  /** Demo accounts (Tayyab, Scott) show their own name and email on Profile, read-only. */
  const demoUser = !!session?.name;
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
  const defaultsDirty = ratesDirty || scheduleDirty || presetDirty;
  const defaultsTooHigh = defaults.royaltyPct + defaults.feePct + (defaults.serviceFeePct ?? 0) > 100;
  const profileDirty = profileDraft.name !== profile.name || profileDraft.email !== profile.email;

  /** A franchise's own configuration: its franchise-level override if it has one, else its rates as they stand. */
  const configOf = (f: Franchise): OverrideDraft => {
    const o = feeOverrides.find((x) => x.franchiseId === f.id && !x.territory) ?? feeOverrides.find((x) => x.franchiseId === f.id);
    return o
      ? { ...o }
      : { franchiseId: f.id, royaltyPct: f.royaltyPct ?? feeDefaults.royaltyPct, feePct: f.feePct ?? feeDefaults.feePct, serviceFeePct: f.serviceFeePct ?? 0 };
  };
  const ratesOf = (f: Franchise) => configOf(f);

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
    { key: 'service', label: 'Service', align: 'right', value: (f) => ratesOf(f).serviceFeePct ?? 0, render: (f) => muted(rateText(ratesOf(f).serviceFeePct ?? 0, ratesOf(f).serviceType)) },
    {
      key: 'source',
      label: 'Rates',
      value: (f) => (overriddenIds.has(f.id) ? 'Overridden' : 'Global'),
      render: (f) => <StatusChip tone={overriddenIds.has(f.id) ? 'info' : 'neutral'} label={overriddenIds.has(f.id) ? 'Overridden' : 'Global'} />,
    },
  ];

  const franchiseOptions = Object.fromEntries([['', 'All'], ...franchises.map((f) => [f.id, f.name])]) as Record<string, string>;
  const visibleFranchises = franchiseFilter ? franchises.filter((f) => f.id === franchiseFilter) : franchises;

  const group = NAV[tab];
  const activeItem = group.items.find((i) => i.key === section) ?? group.items[0];

  // Save lives in the section header; Reset/Cancel only appear once something has changed.
  const headerActions: ReactNode =
    activeItem.key === 'defaults' && !readOnly ? (
      <>
        {defaultsDirty && (
          <Button variant="outlined" color="secondary" onClick={() => {
            setDefaults(feeDefaults);
            setSchedule(billSchedule);
            setPresetDraft(defaultPresetLines);
          }}>
            Reset
          </Button>
        )}
        <Button
          variant="contained"
          disabled={!defaultsDirty || defaultsTooHigh}
          onClick={() => {
            if (ratesDirty) setFeeDefaults(defaults);
            if (scheduleDirty) setBillSchedule(schedule);
            if (presetDirty) setDefaultPresetLines(presetDraft);
            setToast('Global settings saved');
          }}
        >
          Save changes
        </Button>
      </>
    ) : activeItem.key === 'profile' && !demoUser ? (
      <>
        {profileDirty && (
          <Button variant="outlined" color="secondary" onClick={() => setProfileDraft(profile)}>
            Cancel
          </Button>
        )}
        <Button
          variant="contained"
          disabled={!profileDirty}
          onClick={() => {
            setProfile(profileDraft);
            setToast('Profile saved');
          }}
        >
          Save profile
        </Button>
      </>
    ) : null;

  return (
    <AppShell crumbs={[{ label: 'Settings' }]}>
      <WorkspaceShell>
        <Box sx={{ px: { xs: 2, md: 4 }, borderBottom: `1px solid ${colors.line}`, flexShrink: 0, bgcolor: colors.paper }}>
          <Tabs
            value={tab}
            onChange={(_, v: number) => {
              setTab(v);
              setSection(NAV[v].items[0].key);
            }}
            variant="scrollable"
            scrollButtons={false}
            sx={tabsSx}
          >
            {NAV.map((g) => (
              <Tab key={g.label} label={g.label} disableRipple />
            ))}
          </Tabs>
        </Box>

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
            {/* Section sub-navigation */}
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
                    onClick={() => setSection(item.key)}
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
                      color: active ? colors.green : polish.headText,
                      bgcolor: active ? colors.greenSoft : 'transparent',
                      whiteSpace: 'nowrap',
                      transition: 'background-color 120ms, color 120ms',
                      '&:hover': { bgcolor: active ? colors.greenSoft : colors.surface, color: active ? colors.green : colors.ink },
                      '&:focus-visible': { boxShadow: shadows.focusRing },
                    }}
                  >
                    {item.label}
                  </Box>
                );
              })}
            </Box>

            {/* Section content */}
            <Box sx={{ minWidth: 0 }}>
              {/* Section header: 16/700 title, description, actions on the right (payment-portal). */}
              <Box
                sx={{
                  pb: 2.5,
                  borderBottom: `1px solid ${colors.line}`,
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
                      ? 'Configure billing terms and line items for each franchise, or override the Global settings.'
                      : activeItem.description}
                  </Typography>
                </Box>
                {headerActions && <Box sx={{ display: 'flex', gap: 1.5, flexShrink: 0 }}>{headerActions}</Box>}
              </Box>

              {activeItem.key === 'overrides' && (
                <Box sx={{ pt: 1 }}>
                  {readOnly && <ReadOnlyNote />}
                  <DataTable
                    noun={['franchise', 'franchises']}
                    columns={franchiseColumns}
                    rows={visibleFranchises}
                    rowKey={(f) => f.id}
                    exportName="franchise-configuration.csv"
                    emptyText="No franchises."
                    onRowClick={readOnly ? undefined : (f) => setDrawer(configOf(f))}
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
                  {readOnly && <ReadOnlyNote />}
                  {/* Billing terms: the franchise configuration's grey card, without payment terms. */}
                  <Box sx={{ mt: 2, bgcolor: colors.surface, borderRadius: '12px', px: 2.5, pt: 2.25, pb: 2.5 }}>
                    <Typography component="h3" sx={{ fontSize: 16, fontWeight: 700, lineHeight: '24px', color: colors.ink }}>
                      Billing terms
                    </Typography>
                    <Typography sx={{ mt: 0.25, fontSize: 13, color: colors.ink600 }}>
                      Applied to all new bills for franchises that have not been overridden.
                    </Typography>
                    <Box sx={{ mt: 2, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' }, columnGap: 2, rowGap: 2 }}>
                      <DefaultsField label="Royalty (%)" ariaLabel="Default royalty percent" max={100} value={defaults.royaltyPct} disabled={readOnly} onChange={(royaltyPct) => setDefaults((d) => ({ ...d, royaltyPct }))} />
                      <DefaultsField label="Territory (%)" ariaLabel="Default territory percent" max={100} value={defaults.feePct} disabled={readOnly} onChange={(feePct) => setDefaults((d) => ({ ...d, feePct }))} />
                      <DefaultsField label="Service (%)" ariaLabel="Default service percent" max={100} value={defaults.serviceFeePct ?? 0} disabled={readOnly} onChange={(serviceFeePct) => setDefaults((d) => ({ ...d, serviceFeePct }))} />
                    </Box>
                    {defaultsTooHigh && (
                      <Typography sx={{ mt: 1, fontSize: 12, color: colors.red }}>The royalty, territory and service percentages together cannot exceed 100%.</Typography>
                    )}
                  </Box>
                  <LineItemsPreset
                    sx={{ mt: 3 }}
                    lines={presetDraft}
                    onChange={setPresetDraft}
                    accounts={accountOptions()}
                    rates={{ royaltyPct: defaults.royaltyPct, feePct: defaults.feePct, servicePct: defaults.serviceFeePct ?? 0 }}
                    disabled={readOnly}
                    description="The line items added for each invoice on a bill, and the account each line posts to. Applies to all franchises that have not been overridden."
                  />
                  <BillScheduleCard
                    value={schedule}
                    onChange={setSchedule}
                    disabled={readOnly}
                    lastRun={lastScheduledRun}
                    description="Automatically creates one bill per franchise for all paid, unbilled invoices. Franchises with their own bill schedule follow it instead."
                    onRunNow={() => {
                      const { created, included } = runScheduledBills();
                      setToast(created ? `Created ${created} ${created === 1 ? 'bill' : 'bills'} from ${included} remaining ${included === 1 ? 'invoice' : 'invoices'}` : 'No remaining invoices to bill');
                    }}
                  />
                </Box>
              )}

              {activeItem.key === 'profile' && (
                <Box sx={{ pt: 1 }}>
                  <Row label="Name">
                    <TextField
                      size="small"
                      value={demoUser ? (session?.name ?? '') : profileDraft.name}
                      disabled={demoUser}
                      onChange={(e) => setProfileDraft((p) => ({ ...p, name: e.target.value }))}
                      slotProps={{ htmlInput: { 'aria-label': 'Name' } }}
                      sx={textFieldSx}
                    />
                  </Row>
                  <Row label="Email">
                    <TextField
                      size="small"
                      value={demoUser ? (session?.email ?? '') : profileDraft.email}
                      disabled={demoUser}
                      onChange={(e) => setProfileDraft((p) => ({ ...p, email: e.target.value }))}
                      slotProps={{ htmlInput: { 'aria-label': 'Email' } }}
                      sx={textFieldSx}
                    />
                  </Row>
                  <Row label="Role" hint="Assigned by your organization's administrator.">
                    <Typography sx={{ fontSize: 14, color: colors.ink, fontWeight: 500 }}>{demoUser ? (session?.title ?? '') : profileDraft.role}</Typography>
                  </Row>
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
                      value={accountant ? 'read' : settingsAccess}
                      disabled={!admin}
                      onChange={(e) => {
                        setSettingsAccess(e.target.value as 'read' | 'write');
                        setToast('Access updated');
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

              {activeItem.key === 'audit' && (
                <Box sx={{ pt: 1 }}>
                  <AuditLogList entries={audit} />
                </Box>
              )}
            </Box>
          </Box>
        </WorkspaceBody>
      </WorkspaceShell>

      <FranchiseConfigDrawer
        draft={drawer}
        onChange={setDrawer}
        onClose={() => setDrawer(null)}
        onSave={(d) => {
          const { termsDays: days, vendorCode: code, ...override } = d;
          upsertFeeOverride({ ...override, territory: override.territory || undefined });
          if (days !== undefined) setFranchiseTerms(d.franchiseId, days);
          const f = franchises.find((x) => x.id === d.franchiseId);
          if (f && code !== undefined) {
            // The franchise's own vendor clears the choice; another franchise's vendor is kept on it.
            setFranchiseVendor(f.id, code === ownVendor(f).code ? undefined : vendorOptions(franchises).find((v) => v.code === code));
          }
          setToast(`${franchiseName(d.franchiseId)} configuration saved`);
          setDrawer(null);
        }}
        franchises={franchises}
      />

      <Snackbar open={Boolean(toast)} autoHideDuration={3000} onClose={() => setToast(null)} message={toast} />
    </AppShell>
  );
}
