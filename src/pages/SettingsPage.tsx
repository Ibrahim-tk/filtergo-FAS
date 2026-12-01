import { useState, type ReactNode } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import MenuItem from '@mui/material/MenuItem';
import Snackbar from '@mui/material/Snackbar';
import Switch from '@mui/material/Switch';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import AddRounded from '@mui/icons-material/AddRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import { AppShell } from '../components/layout/AppShell';
import { WorkspaceBody, WorkspaceShell } from '../components/ui/WorkspaceShell';
import { AuditLogList, DataTable, type DataColumn } from '../components/fas';
import { filterSelectProps } from '../components/fas/filterSelect';
import { rowActionSx } from '../components/fas/rowActions';
import { DrawerFooter } from '../components/fas/DrawerFooter';
import { useFas } from '../state/fasStore';
import type { FeeOverride } from '../types/fas';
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

function clampPct(n: number) {
  if (Number.isNaN(n)) return 0;
  return Math.min(100, Math.max(0, Math.round(n * 10) / 10));
}

/** Uppercase group label + content, separated by a full-width divider; 24px drawer gutter (SoT §8). */
function Section({ title, description, children, last }: { title: string; description?: string; children: ReactNode; last?: boolean }) {
  return (
    <Box sx={{ px: 3, py: 3, borderBottom: last ? 'none' : `1px solid ${colors.line}` }}>
      <Typography
        sx={{ fontSize: 12, fontWeight: 600, lineHeight: '18px', letterSpacing: '0.04em', textTransform: 'uppercase', color: polish.headText }}
      >
        {title}
      </Typography>
      {description && <Typography sx={{ fontSize: 13, color: colors.ink600, mt: 0.5 }}>{description}</Typography>}
      <Box sx={{ mt: 1 }}>{children}</Box>
    </Box>
  );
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
    label: 'Fee rules',
    items: [
      { key: 'overrides', label: 'Franchise overrides', description: '' },
      { key: 'defaults', label: 'Brand-wide defaults', description: 'Royalty and territory fee used when a franchise has no override.' },
    ],
  },
  {
    label: 'Account',
    items: [
      { key: 'profile', label: 'Profile', description: 'Shown on audit entries and exported reports.' },
      { key: 'access', label: 'Access', description: 'Who can view or change fee rules.' },
    ],
  },
  {
    label: 'Audit log',
    items: [{ key: 'audit', label: 'Activity', description: 'Every change to fee rules, profile and access.' }],
  },
];

function ReadOnlyNote() {
  return (
    <Alert severity="info" sx={{ mb: 1.5 }}>
      You have read-only access to fee settings. Ask an admin for write access.
    </Alert>
  );
}

type OverrideDraft = Omit<FeeOverride, 'id'> & { id?: string };

export default function SettingsPage() {
  const {
    feeDefaults,
    setFeeDefaults,
    feeOverrides,
    upsertFeeOverride,
    removeFeeOverride,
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
  // Settings always renders under the design-audit theme (AppShell), but this component sits above the provider.
  const rowAction = rowActionSx(true);

  const franchiseName = (id: string) => franchises.find((f) => f.id === id)?.name ?? id;
  const overriddenIds = new Set(feeOverrides.map((o) => o.franchiseId));
  const onDefaults = franchises.filter((f) => !overriddenIds.has(f.id)).length;
  const defaultsDirty =
    defaults.royaltyPct !== feeDefaults.royaltyPct || defaults.feePct !== feeDefaults.feePct;
  const profileDirty = profileDraft.name !== profile.name || profileDraft.email !== profile.email;

  const newOverride = (): OverrideDraft => {
    const fr = franchises.find((f) => !overriddenIds.has(f.id)) ?? franchises[0];
    return {
      franchiseId: fr?.id ?? '',
      territory: fr?.territory ?? '',
      royaltyPct: feeDefaults.royaltyPct,
      feePct: feeDefaults.feePct,
    };
  };

  const overrideColumns: DataColumn<FeeOverride>[] = [
    {
      key: 'franchise',
      label: 'Franchise',
      value: (o) => franchiseName(o.franchiseId),
      render: (o) => <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{franchiseName(o.franchiseId)}</Typography>,
    },
    { key: 'territory', label: 'Territory', value: (o) => o.territory || 'All territories' },
    { key: 'royalty', label: 'Royalty', align: 'right', value: (o) => o.royaltyPct, render: (o) => `${o.royaltyPct}%` },
    { key: 'fee', label: 'Territory fee', align: 'right', value: (o) => o.feePct, render: (o) => `${o.feePct}%` },
    ...(readOnly
      ? []
      : [
          {
            key: 'actions',
            label: 'Actions',
            align: 'right' as const,
            value: () => '',
            render: (o: FeeOverride) => (
              <Box sx={{ display: 'flex', gap: 0.75, justifyContent: 'flex-end' }} onClick={(e) => e.stopPropagation()}>
                <Tooltip title="Edit override">
                  <IconButton size="small" aria-label={`Edit ${franchiseName(o.franchiseId)} override`} sx={rowAction.sync} onClick={() => setDrawer({ ...o })}>
                    <EditOutlined sx={{ fontSize: 16 }} />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Remove override">
                  <IconButton
                    size="small"
                    aria-label={`Remove ${franchiseName(o.franchiseId)} override`}
                    sx={rowAction.del}
                    onClick={() => {
                      removeFeeOverride(o.id);
                      setToast(`Removed override for ${franchiseName(o.franchiseId)}`);
                    }}
                  >
                    <DeleteOutlineRounded sx={{ fontSize: 16 }} />
                  </IconButton>
                </Tooltip>
              </Box>
            ),
          },
        ]),
  ];

  const franchiseOptions = Object.fromEntries([
    ['', 'All'],
    ...franchises.filter((f) => overriddenIds.has(f.id)).map((f) => [f.id, f.name]),
  ]) as Record<string, string>;
  const visibleOverrides = franchiseFilter ? feeOverrides.filter((o) => o.franchiseId === franchiseFilter) : feeOverrides;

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
                      ? `Custom royalty and territory fee rates per franchise. ${onDefaults} of ${franchises.length} franchises use the brand-wide defaults.`
                      : activeItem.description}
                  </Typography>
                </Box>
                {headerActions && <Box sx={{ display: 'flex', gap: 1.5, flexShrink: 0 }}>{headerActions}</Box>}
              </Box>

              {activeItem.key === 'overrides' && (
                <Box sx={{ pt: 1 }}>
                  {readOnly && <ReadOnlyNote />}
                  <DataTable
                    noun={['override', 'overrides']}
                    columns={overrideColumns}
                    rows={visibleOverrides}
                    rowKey={(o) => o.id}
                    exportName="fee-overrides.csv"
                    emptyText={
                      franchiseFilter
                        ? 'No overrides for this franchise.'
                        : 'No overrides yet — every franchise uses the brand-wide defaults.'
                    }
                    onRowClick={readOnly ? undefined : (o) => setDrawer({ ...o })}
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
                    toolbarActions={
                      !readOnly && (
                        <Button
                          variant="outlined"
                          color="secondary"
                          size="small"
                          startIcon={<AddRounded />}
                          onClick={() => setDrawer(newOverride())}
                        >
                          Add override
                        </Button>
                      )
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
                  <Row label="Territory fee">
                    <PctInput
                      ariaLabel="Default territory fee percent"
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
                    label="Fee settings access"
                    hint="Read-only users can view fee rules but cannot change defaults or overrides."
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
                      slotProps={{ htmlInput: { 'aria-label': 'Fee settings access' } }}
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

      <Drawer
        anchor="right"
        open={!!drawer}
        onClose={() => setDrawer(null)}
        PaperProps={{
          sx: { width: { xs: '100%', md: '50vw' }, maxWidth: '100%', boxShadow: '-8px 0 24px rgba(16, 24, 40, 0.08)' },
        }}
      >
        {drawer && (
          <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            <Box
              sx={{
                px: 3,
                py: 2.5,
                borderBottom: `1px solid ${colors.line}`,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: 2,
              }}
            >
              <Box>
                <Typography sx={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>
                  {drawer.id ? 'Edit override' : 'Add override'}
                </Typography>
                <Typography sx={{ fontSize: 13, color: colors.ink600, mt: 0.5 }}>
                  Defaults are {feeDefaults.royaltyPct}% royalty · {feeDefaults.feePct}% territory fee
                </Typography>
              </Box>
              <Tooltip title="Close">
                <IconButton
                  onClick={() => setDrawer(null)}
                  aria-label="Close"
                  size="small"
                  sx={{ width: 32, height: 32, border: `1px solid ${colors.line}`, borderRadius: `${polish.radius.md}px` }}
                >
                  <CloseRounded fontSize="small" />
                </IconButton>
              </Tooltip>
            </Box>

            <Box sx={{ flex: 1, overflow: 'auto' }}>
              <Section title="Franchise">
                <Row label="Franchise">
                  <TextField
                    select
                    size="small"
                    value={drawer.franchiseId}
                    disabled={!!drawer.id}
                    onChange={(e) => {
                      const fr = franchises.find((f) => f.id === e.target.value);
                      setDrawer((d) => d && { ...d, franchiseId: e.target.value, territory: fr?.territory ?? '' });
                    }}
                    slotProps={{ htmlInput: { 'aria-label': 'Franchise' } }}
                    sx={textFieldSx}
                  >
                    {franchises.map((f) => (
                      <MenuItem key={f.id} value={f.id}>
                        {f.name} · {f.territory}
                        {overriddenIds.has(f.id) && f.id !== drawer.franchiseId ? ' (has override)' : ''}
                      </MenuItem>
                    ))}
                  </TextField>
                </Row>
                <Row label="Territory" hint="Leave blank to apply to all of the franchise's territories.">
                  <TextField
                    size="small"
                    value={drawer.territory ?? ''}
                    onChange={(e) => setDrawer((d) => d && { ...d, territory: e.target.value })}
                    slotProps={{ htmlInput: { 'aria-label': 'Territory' } }}
                    sx={textFieldSx}
                  />
                </Row>
              </Section>
              <Section title="Fees" last>
                <Row label="Royalty">
                  <PctInput
                    ariaLabel="Override royalty percent"
                    value={drawer.royaltyPct}
                    onChange={(royaltyPct) => setDrawer((d) => d && { ...d, royaltyPct })}
                  />
                </Row>
                <Row label="Territory fee">
                  <PctInput
                    ariaLabel="Override territory fee percent"
                    value={drawer.feePct}
                    onChange={(feePct) => setDrawer((d) => d && { ...d, feePct })}
                  />
                </Row>
              </Section>
            </Box>

            <DrawerFooter onCancel={() => setDrawer(null)}>
              <Button
                variant="contained"
                disabled={!drawer.franchiseId}
                onClick={() => {
                  upsertFeeOverride({ ...drawer, territory: drawer.territory || undefined });
                  setToast(`${drawer.id ? 'Updated' : 'Added'} override for ${franchiseName(drawer.franchiseId)}`);
                  setDrawer(null);
                }}
              >
                {drawer.id ? 'Save override' : 'Add override'}
              </Button>
            </DrawerFooter>
          </Box>
        )}
      </Drawer>

      <Snackbar open={Boolean(toast)} autoHideDuration={3000} onClose={() => setToast(null)} message={toast} />
    </AppShell>
  );
}
