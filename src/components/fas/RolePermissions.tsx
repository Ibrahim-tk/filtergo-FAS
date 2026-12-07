import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';
import WorkspacePremiumOutlined from '@mui/icons-material/WorkspacePremiumOutlined';
import SpaceDashboardOutlined from '@mui/icons-material/SpaceDashboardOutlined';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import RequestQuoteOutlined from '@mui/icons-material/RequestQuoteOutlined';
import PaymentsOutlined from '@mui/icons-material/PaymentsOutlined';
import AssessmentOutlined from '@mui/icons-material/AssessmentOutlined';
import SettingsOutlined from '@mui/icons-material/SettingsOutlined';
import HistoryOutlined from '@mui/icons-material/HistoryOutlined';
import { colors, transition } from '../../theme/tokens';
import { SegmentPill } from '../ui/SegmentPill';
import { TableCheckbox } from '../ui/TableCheckbox';

export type PermissionAction = 'view' | 'create' | 'update' | 'delete';
export const ACTIONS: { key: PermissionAction; label: string }[] = [
  { key: 'view', label: 'View' },
  { key: 'create', label: 'Create' },
  { key: 'update', label: 'Update' },
  { key: 'delete', label: 'Delete' },
];

export type RoleScope = 'ho' | 'franchise';
export type Role = { id: string; label: string; scope: RoleScope };

/** Home Office roles run billing for every franchise; franchise roles only see their own franchise. */
export const ROLES: Role[] = [
  { id: 'administrator', label: 'Administrator', scope: 'ho' },
  { id: 'home-officer', label: 'Home Officer', scope: 'ho' },
  { id: 'accountant', label: 'Accountant', scope: 'ho' },
  { id: 'franchise-owner', label: 'Franchise Owner', scope: 'franchise' },
  { id: 'franchise-manager', label: 'Franchise Manager', scope: 'franchise' },
];

type Module = { id: string; label: string; icon?: ReactNode; actions?: PermissionAction[]; children?: Module[] };

const icon = (node: ReactNode) => <Box component="span" sx={{ display: 'grid', placeItems: 'center', color: colors.ink700, '& svg': { fontSize: 18 } }}>{node}</Box>;

/** The dashboard's own modules. A group's actions are its children's; a dash marks an action a module doesn't have. */
const MODULES: Module[] = [
  { id: 'dashboard', label: 'Dashboard', icon: icon(<SpaceDashboardOutlined />), actions: ['view'] },
  // Invoices come in from QuickBooks: they're viewed, and only "Other" invoices' rates are updated.
  { id: 'invoices', label: 'Invoices', icon: icon(<ReceiptLongOutlined />), actions: ['view', 'update'] },
  {
    id: 'bills',
    label: 'Bills',
    icon: icon(<RequestQuoteOutlined />),
    children: [
      { id: 'bills.records', label: 'Bill records', actions: ['view', 'create', 'update', 'delete'] },
      { id: 'bills.approval', label: 'Bill approval', actions: ['view', 'update'] },
    ],
  },
  { id: 'payments', label: 'Payments', icon: icon(<PaymentsOutlined />), actions: ['view', 'create', 'update'] },
  { id: 'reports', label: 'Reports', icon: icon(<AssessmentOutlined />), actions: ['view'] },
  {
    id: 'settings',
    label: 'Settings',
    icon: icon(<SettingsOutlined />),
    children: [
      { id: 'settings.global', label: 'Global billing terms', actions: ['view', 'update'] },
      { id: 'settings.franchises', label: 'Franchise configuration', actions: ['view', 'update'] },
      { id: 'settings.schedule', label: 'Bill schedule', actions: ['view', 'update'] },
      { id: 'settings.access', label: 'Roles & permissions', actions: ['view', 'update'] },
    ],
  },
  { id: 'audit', label: 'Audit log', icon: icon(<HistoryOutlined />), actions: ['view'] },
];

/** Every module that holds its own permissions (groups hold none of their own). */
const LEAVES = MODULES.flatMap((m) => m.children ?? [m]);
const leavesOf = (m: Module) => m.children ?? [m];
const actionsOf = (m: Module): PermissionAction[] => ACTIONS.map((a) => a.key).filter((a) => leavesOf(m).some((l) => l.actions?.includes(a)));

/**
 * Whether a role's grants allow an action on a module. A group (Bills, Settings) allows it when any of its parts
 * does, so "can view Settings" means at least one settings page is open to the role.
 */
export function canDo(grants: Record<string, PermissionAction[]>, moduleId: string, action: PermissionAction = 'view'): boolean {
  const group = MODULES.find((m) => m.id === moduleId && m.children);
  const ids = group ? group.children!.map((c) => c.id) : [moduleId];
  return ids.some((id) => grants[id]?.includes(action));
}

/** Per role, per module: the actions it may take. */
export type RolePermissions = Record<string, Record<string, PermissionAction[]>>;

const all = () => Object.fromEntries(LEAVES.map((l) => [l.id, [...(l.actions ?? [])]]));
const only = (grants: Record<string, PermissionAction[]>) => Object.fromEntries(LEAVES.map((l) => [l.id, grants[l.id] ?? []]));

/** Defaults that match how the dashboard treats each demo account today. */
export function defaultRolePermissions(): RolePermissions {
  return {
    administrator: all(),
    // Home Officer: everything but changing who can do what.
    'home-officer': { ...all(), 'settings.access': ['view'] },
    // Accountant: approves and pays bills, reads invoices; settings read-only. No dashboard: he lands on FAS.
    accountant: only({
      invoices: ['view'],
      'bills.records': ['view'],
      'bills.approval': ['view', 'update'],
      payments: ['view', 'create', 'update'],
      reports: ['view'],
      'settings.global': ['view'],
      'settings.franchises': ['view'],
      'settings.schedule': ['view'],
      'settings.access': ['view'],
      audit: ['view'],
    }),
    // Franchise owner: their own franchise's invoices, bills, payments and report.
    'franchise-owner': only({ invoices: ['view'], 'bills.records': ['view'], payments: ['view'], reports: ['view'] }),
    'franchise-manager': only({ invoices: ['view'], reports: ['view'] }),
  };
}

/** Left column: the Home Office / Franchise switch, then that side's roles. */
export function RolesNav({ scope, onScope, roleId, onRole }: { scope: RoleScope; onScope: (s: RoleScope) => void; roleId: string; onRole: (id: string) => void }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Box role="radiogroup" aria-label="Role type" sx={{ position: 'relative', display: 'grid', gridTemplateColumns: '1fr 1fr', p: '3px', gap: '3px', borderRadius: '8px', border: `1px solid ${colors.line}`, bgcolor: colors.paper }}>
        <SegmentPill color={colors.green} inset={3} />
        {(
          [
            ['ho', 'HO'],
            ['franchise', 'Franchise'],
          ] as const
        ).map(([v, label]) => {
          const on = scope === v;
          return (
            <ButtonBase
              key={v}
              role="radio"
              aria-checked={on}
              onClick={() => onScope(v)}
              sx={{
                height: 34,
                borderRadius: '6px',
                fontSize: 14,
                fontWeight: on ? 600 : 500,
                fontFamily: 'inherit',
                position: 'relative',
                zIndex: 1,
                color: on ? colors.paper : colors.ink700,
                bgcolor: 'transparent',
                transition: transition(['background-color', 'color']),
                '&:hover': { bgcolor: on ? 'transparent' : colors.surface },
                '&:focus-visible': { outline: `2px solid ${colors.green}`, outlineOffset: 1 },
              }}
            >
              {label}
            </ButtonBase>
          );
        })}
      </Box>
      <Box component="nav" aria-label="Roles" sx={{ mt: 2, display: 'flex', flexDirection: { xs: 'row', md: 'column' }, gap: 0.5, overflowX: { xs: 'auto', md: 'visible' } }}>
        {ROLES.filter((r) => r.scope === scope).map((r) => {
          const on = r.id === roleId;
          return (
            <ButtonBase
              key={r.id}
              aria-current={on ? 'page' : undefined}
              onClick={() => onRole(r.id)}
              sx={{
                justifyContent: 'flex-start',
                flexShrink: 0,
                minHeight: 40,
                px: 1.75,
                borderRadius: '8px',
                fontSize: 14,
                fontWeight: on ? 600 : 500,
                fontFamily: 'inherit',
                color: on ? colors.paper : colors.ink700,
                bgcolor: on ? colors.green : 'transparent',
                whiteSpace: 'nowrap',
                transition: 'background-color 120ms ease, color 120ms ease',
                '&:hover': { bgcolor: on ? colors.green : colors.surface, color: on ? colors.paper : colors.ink },
                '&:focus-visible': { outline: `2px solid ${colors.green}`, outlineOffset: 1 },
              }}
            >
              {r.label}
            </ButtonBase>
          );
        })}
      </Box>
    </Box>
  );
}

const cell = { height: 48, px: 1, textAlign: 'center', borderLeft: `1px solid ${colors.line}`, width: { xs: 72, md: 112 } } as const;

/**
 * The permissions matrix: Modules × View / Create / Update / Delete on a green header. Top-level modules sit on grey
 * rows, their parts indented on white. "Has full access" and each group tick every box under them; a dash marks an
 * action the module doesn't have.
 */
export function PermissionMatrix({ value, onChange, disabled }: { value: Record<string, PermissionAction[]>; onChange: (next: Record<string, PermissionAction[]>) => void; disabled?: boolean }) {
  const has = (leaf: string, a: PermissionAction) => value[leaf]?.includes(a) ?? false;
  /** Checked when every module with this action has it, indeterminate when only some do. */
  const stateOf = (leaves: Module[], a: PermissionAction) => {
    const able = leaves.filter((l) => l.actions?.includes(a));
    const on = able.filter((l) => has(l.id, a)).length;
    return { checked: able.length > 0 && on === able.length, indeterminate: on > 0 && on < able.length };
  };
  const set = (leaves: Module[], a: PermissionAction, on: boolean) => {
    const next = { ...value };
    for (const l of leaves) {
      if (!l.actions?.includes(a)) continue;
      const cur = next[l.id] ?? [];
      // View goes with any other action: granting one grants view, taking view away takes the rest.
      if (on) next[l.id] = [...new Set([...cur, a, 'view' as const])];
      else next[l.id] = a === 'view' ? [] : cur.filter((x) => x !== a);
    }
    onChange(next);
  };

  const box = (leaves: Module[], a: PermissionAction, label: string) => {
    const s = stateOf(leaves, a);
    return (
      <TableCheckbox
        checked={s.checked}
        indeterminate={s.indeterminate}
        disabled={disabled}
        onChange={(_, on) => set(leaves, a, s.indeterminate ? true : on)}
        slotProps={{ input: { 'aria-label': `${label}: ${a}` } }}
      />
    );
  };
  const dash = <Box component="span" aria-label="Not applicable" sx={{ color: colors.ink500 }}>–</Box>;

  const row = (m: Module, opts: { level: 0 | 1; leaves: Module[]; actions: PermissionAction[]; iconNode?: ReactNode }) => (
    <Box component="tr" key={m.id} sx={{ bgcolor: opts.level === 0 ? colors.surface : colors.paper, borderBottom: `1px solid ${colors.line}` }}>
      <Box component="td" sx={{ height: 48, pl: opts.level === 0 ? 2 : 6, pr: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
          {opts.iconNode}
          <Typography sx={{ fontSize: 14, fontWeight: opts.level === 0 ? 600 : 500, color: colors.ink }}>{m.label}</Typography>
        </Box>
      </Box>
      {ACTIONS.map((a) => (
        <Box component="td" key={a.key} sx={cell}>
          {opts.actions.includes(a.key) ? box(opts.leaves, a.key, m.label) : dash}
        </Box>
      ))}
    </Box>
  );

  return (
    <Box sx={{ border: `1px solid ${colors.line}`, borderRadius: 0, overflow: 'hidden' }}>
      <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <Box component="tr" sx={{ bgcolor: colors.green }}>
            <Box component="th" sx={{ height: 48, px: 2, textAlign: 'left', fontSize: 14, fontWeight: 600, color: colors.paper }}>Modules</Box>
            {ACTIONS.map((a) => (
              <Box component="th" key={a.key} sx={{ ...cell, borderLeft: 'none', fontSize: 14, fontWeight: 600, color: colors.paper }}>
                {a.label}
              </Box>
            ))}
          </Box>
        </thead>
        <tbody>
          {row(
            { id: 'all', label: 'Has full access to all modules' },
            { level: 0, leaves: LEAVES, actions: ACTIONS.map((a) => a.key), iconNode: icon(<WorkspacePremiumOutlined />) },
          )}
          {MODULES.flatMap((m) => [
            row(m, { level: 0, leaves: leavesOf(m), actions: actionsOf(m), iconNode: m.icon }),
            ...(m.children ?? []).map((c) => row(c, { level: 1, leaves: [c], actions: c.actions ?? [] })),
          ])}
        </tbody>
      </Box>
    </Box>
  );
}
