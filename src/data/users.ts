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
  /** Franchise owners with several franchises: every one they own (the first is franchiseId). */
  franchiseIds?: string[];
  /** Label on the login page's quick-pick segment (defaults to the name). */
  pickLabel?: string;
};

export const DEMO_USERS: DemoUser[] = [
  // Scott: Home Office admin with full access (Invoices, Bills and Payments in FAS, editable settings).
  { email: 'scott@pureairfranchise.com', password: 'HomeOffice@2026', name: 'Scott', title: 'Home Officer', role: 'admin', pickLabel: 'HO' },
  // Tayyab: accountant. FAS shows Invoices and Bills: he reviews invoices and makes bills.
  { email: 'tayyab@pureairfranchise.com', password: 'Payments@2026', name: 'Tayyab', title: 'Accountant', role: 'accountant', pickLabel: 'Accountant' },
  // Marcus: franchise owner of FG0001 and FG0010. FAS shows only his own franchise's report: no franchise menu, bills or settings.
  { email: 'marcus@lonestarairfilters.com', password: 'Franchise@2026', name: 'Marcus', title: 'Franchise owner', role: 'franchise', franchiseId: 'fr-01', franchiseIds: ['fr-01', 'fr-10'], pickLabel: 'Franchise' },
];

/** The login page's quick-pick segment: these accounts, in this order. */
export const LOGIN_PICKS = ['Tayyab', 'Scott', 'Marcus'] as const;

export const findDemoUser = (email: string) => DEMO_USERS.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
