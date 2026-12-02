import { useState, type ReactNode } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import InputAdornment from '@mui/material/InputAdornment';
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
import { FranchiseConfigDrawer, type OverrideDraft } from '../components/fas/FranchiseConfigDrawer';
import { useFas } from '../state/fasStore';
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

/** "15%" for a percentage rate, "$12.50" for a flat amount per invoice. */
const rateText = (value: number, type?: string) => (type === 'amount' ? `$${value.toFixed(2)}` : `${value}%`);

function clampPct(n: number) {
  if (Number.isNaN(n)) return 0;
  return Math.min(100, Math.max(0, Math.round(n * 10) / 10));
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

function PctInput({
  value,
  onChange,
  disabled,
  ariaLabel,
}: {
  value: number;
  onChange: (n: number) => void;
  disabled?: boolean;
  ariaLabel: string;
}) {
  return (
    <TextField
      type="number"
      size="small"
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(clampPct(Number(e.target.value)))}
      slotProps={{
        htmlInput: { min: 0, max: 100, step: 0.1, 'aria-label': ariaLabel },
        input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
      }}
      sx={{ width: 120, '& .MuiOutlinedInput-root': fieldRootSx }}
    />
  );
}

const textFieldSx = { width: '100%', maxWidth: 360, '& .MuiOutlinedInput-root': fieldRootSx };

type SectionKey = 'overrides' | 'defaults' | 'profile' | 'access' | 'audit';

/** Top tabs group the settings; each tab has its own left-hand section list. */
const NAV: { label: string; items: { key: SectionKey; label: string; description: string }[] }[] = [
  {
    label: 'Configuration',
    items: [
      { key: 'overrides', label: 'Franchises', description: '' },
      { key: 'defaults', label: 'Brand-wide defaults', description: 'Royalty and territory rates used when a franchise has no override.' },
    ],
  },
  {
    label: 'Account',
    items: [
      { key: 'profile', label: 'Profile', description: 'Shown on audit entries and exported reports.' },
      { key: 'access', label: 'Access', description: 'Who can view or change rates.' },
    ],
  },
  {
    label: 'Audit log',
    items: [{ key: 'audit', label: 'Activity', description: 'Every change to rates, profile and access.' }],
  },
];

function ReadOnlyNote() {
  return (
    <Alert severity="info" sx={{ mb: 1.5 }}>
      You have read-only access to rate settings. Ask an admin for write access.
    </Alert>
  );
}


export default function SettingsPage() {
  const {
    feeDefaults,
    setFeeDefaults,
    feeOverrides,
    upsertFeeOverride,
    setFranchiseTerms,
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
  const [section, setSection] = useState<SectionKey>('overrides');
  const [franchiseFilter, setFranchiseFilter] = useState('');
  const [defaults, setDefaults] = useState(feeDefaults);
  const [profileDraft, setProfileDraft] = useState(profile);
  const [drawer, setDrawer] = useState<OverrideDraft | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const readOnly = settingsAccess === 'read';

  const franchiseName = (id: string) => franchises.find((f) => f.id === id)?.name ?? id;
  const overriddenIds = new Set(feeOverrides.map((o) => o.franchiseId));
  const onDefaults = franchises.filter((f) => !overriddenIds.has(f.id)).length;
  const defaultsDirty =
    defaults.royaltyPct !== feeDefaults.royaltyPct || defaults.feePct !== feeDefaults.feePct;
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
      render: (f) => <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{f.name}</Typography>,
    },
    { key: 'location', label: 'Location', value: (f) => f.territory || '—' },
    { key: 'royalty', label: 'Royalty', align: 'right', value: (f) => ratesOf(f).royaltyPct, render: (f) => rateText(ratesOf(f).royaltyPct, ratesOf(f).royaltyType) },
    { key: 'territory', label: 'Territory ($)', align: 'right', value: (f) => ratesOf(f).feePct, render: (f) => rateText(ratesOf(f).feePct, 'amount') },
    {
      key: 'source',
      label: 'Rates',
      value: (f) => (overriddenIds.has(f.id) ? 'Custom' : 'Brand defaults'),
      render: (f) => <StatusChip tone={overriddenIds.has(f.id) ? 'info' : 'neutral'} label={overriddenIds.has(f.id) ? 'Custom' : 'Brand defaults'} />,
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
          <Button variant="outlined" color="secondary" onClick={() => setDefaults(feeDefaults)}>
            Reset
          </Button>
        )}
        <Button
          variant="contained"
          disabled={!defaultsDirty}
          onClick={() => {
            setFeeDefaults(defaults);
            setToast('Brand-wide defaults saved');
          }}
        >
          Save defaults
        </Button>
      </>
    ) : activeItem.key === 'profile' ? (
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
                      ? `Rates and line items for each franchise. ${onDefaults} of ${franchises.length} franchises use the brand-wide rates.`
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
                  <Row label="Royalty">
                    <PctInput
                      ariaLabel="Default royalty percent"
                      value={defaults.royaltyPct}
                      disabled={readOnly}
                      onChange={(royaltyPct) => setDefaults((d) => ({ ...d, royaltyPct }))}
                    />
                  </Row>
                  <Row label="Territory">
                    <PctInput
                      ariaLabel="Default territory percent"
                      value={defaults.feePct}
                      disabled={readOnly}
                      onChange={(feePct) => setDefaults((d) => ({ ...d, feePct }))}
                    />
                  </Row>
                </Box>
              )}

              {activeItem.key === 'profile' && (
                <Box sx={{ pt: 1 }}>
                  <Row label="Name">
                    <TextField
                      size="small"
                      value={profileDraft.name}
                      onChange={(e) => setProfileDraft((p) => ({ ...p, name: e.target.value }))}
                      slotProps={{ htmlInput: { 'aria-label': 'Name' } }}
                      sx={textFieldSx}
                    />
                  </Row>
                  <Row label="Email">
                    <TextField
                      size="small"
                      value={profileDraft.email}
                      onChange={(e) => setProfileDraft((p) => ({ ...p, email: e.target.value }))}
                      slotProps={{ htmlInput: { 'aria-label': 'Email' } }}
                      sx={textFieldSx}
                    />
                  </Row>
                  <Row label="Role" hint="Set by your organization.">
                    <Typography sx={{ fontSize: 14, color: colors.ink, fontWeight: 500 }}>{profileDraft.role}</Typography>
                  </Row>
                </Box>
              )}

              {activeItem.key === 'access' && (
                <Box sx={{ pt: 1 }}>
                  {!isAdmin && (
                    <Alert severity="warning" sx={{ mb: 2 }}>
                      Only admins can change access levels. Turn on Admin below to simulate admin privileges in this
                      prototype.
                    </Alert>
                  )}
                  <Row label="Admin" hint="Prototype toggle.">
                    <Tooltip title={isAdmin ? 'Turn off admin' : 'Turn on admin'}>
                      <Switch
                        checked={isAdmin}
                        onChange={(_, v) => setIsAdmin(v)}
                        slotProps={{ input: { 'aria-label': 'I am an admin' } }}
                      />
                    </Tooltip>
                  </Row>
                  <Row
                    label="Rate settings access"
                    hint="Read-only users can view rates but cannot change franchise configurations or defaults."
                  >
                    <TextField
                      select
                      size="small"
                      value={settingsAccess}
                      disabled={!isAdmin}
                      onChange={(e) => {
                        setSettingsAccess(e.target.value as 'read' | 'write');
                        setToast('Access updated');
                      }}
                      slotProps={{ htmlInput: { 'aria-label': 'Rate settings access' } }}
                      sx={{ width: 200, '& .MuiOutlinedInput-root': fieldRootSx }}
                    >
                      <MenuItem value="write">Write</MenuItem>
                      <MenuItem value="read">Read-only</MenuItem>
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
          const { termsDays: days, ...override } = d;
          upsertFeeOverride({ ...override, territory: override.territory || undefined });
          if (days !== undefined) setFranchiseTerms(d.franchiseId, days);
          setToast(`${franchiseName(d.franchiseId)} configuration saved`);
          setDrawer(null);
        }}
        franchises={franchises}
      />

      <Snackbar open={Boolean(toast)} autoHideDuration={3000} onClose={() => setToast(null)} message={toast} />
    </AppShell>
  );
}
