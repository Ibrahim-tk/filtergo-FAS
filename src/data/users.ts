/**
 * Demo accounts with fixed credentials. Anyone else can still sign in with any email (as the Home Office admin);
 * these accounts sign in only with their own password and get their own access level.
 */
export type UserRole = 'admin' | 'accountant' | 'franchise';

export type DemoUser = {
  email: string;
  password: string;
  name: string;
  /** Shown under the name in the top bar. */
  title: string;
  role: UserRole;
  /** Franchise accounts: the one franchise they can see. */
  franchiseId?: string;
  /** Label on the login page's quick-pick segment (defaults to the name). */
  pickLabel?: string;
};

export const DEMO_USERS: DemoUser[] = [
  // Tayyab: Home Office admin with full access (every FAS tab, editable settings).
  { email: 'tayyab@pureairfranchise.com', password: 'HomeOffice@2026', name: 'Tayyab', title: 'Home Officer', role: 'admin' },
  // Scott: payments accountant. FAS shows him bills and payments only (no invoices), per franchise and consolidated.
  { email: 'scott@pureairfranchise.com', password: 'Payments@2026', name: 'Scott', title: 'Accountant', role: 'accountant' },
  // Marcus: franchise owner (FA0001). FAS shows only his own franchise's report: no franchise menu, bills or settings.
  { email: 'marcus@lonestarairfilters.com', password: 'Franchise@2026', name: 'Marcus', title: 'Franchise owner · FA0001', role: 'franchise', franchiseId: 'fr-01', pickLabel: 'Franchise' },
];

/** The login page's quick-pick segment: these accounts, in this order. */
export const LOGIN_PICKS = ['Tayyab', 'Scott', 'Marcus'] as const;

export const findDemoUser = (email: string) => DEMO_USERS.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
