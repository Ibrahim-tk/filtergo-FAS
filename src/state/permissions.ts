import { useCallback } from 'react';
import { useRole } from './auth';
import { useFas } from './fasStore';
import { canDo, type PermissionAction } from '../components/fas/RolePermissions';

/**
 * The Roles & permissions role the signed-in account plays: the accountant and franchise demo accounts have their
 * own; a Home Office account is an Administrator while Account → Access has Administrator on, else a Home Officer.
 */
export function usePermissionRole(): string {
  const role = useRole();
  const { isAdmin } = useFas();
  if (role === 'accountant') return 'accountant';
  if (role === 'franchise') return 'franchise-owner';
  return isAdmin ? 'administrator' : 'home-officer';
}

/** `can(module, action)` for the signed-in account, from the saved Roles & permissions. */
export function usePermissions() {
  const roleId = usePermissionRole();
  const { rolePermissions } = useFas();
  const grants = rolePermissions[roleId];
  const can = useCallback((moduleId: string, action: PermissionAction = 'view') => !!grants && canDo(grants, moduleId, action), [grants]);
  return { roleId, can };
}

/** Which sidebar pages a role can open. Settings always opens: everyone has their own Account tab. */
export function navAllowed(navId: string, can: (moduleId: string, action?: PermissionAction) => boolean): boolean {
  switch (navId) {
    // The rail shows only FAS, Reports and Settings: Dashboard and Bills are off for everyone.
    case 'dashboard':
      return false;
    case 'invoices':
      return can('invoices') || can('bills') || can('payments') || can('reports');
    case 'bills':
      return false;
    case 'reports':
      return can('reports');
    default:
      return true;
  }
}
