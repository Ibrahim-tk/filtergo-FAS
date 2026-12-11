import { centralNow, todayIso } from '../utils/period';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  companies as seedCompanies,
  franchises as seedFranchises,
  seedAudit,
  seedBills,
  seedFeeDefaults,
  seedFeeOverrides,
  seedInvoices,
  seedProfile,
} from '../data/mockFas';
import type {
  QboBillMeta,
  AuditEntry,
  Bill,
  BillSchedule,
  Company,
  FeeDefaults,
  FeeOverride,
  Vendor,
  Franchise,
  Invoice,
  PresetLine,
  QboConnection,
  SettingsAccess,
  UserProfile,
} from '../types/fas';
import { computePayable, invoiceGross, round2 } from '../utils/payable';
import { useAuth } from './auth';
import { billInvoiceIds } from '../utils/bills';
import { DEFAULT_BILL_DUE_DAYS, billDueDate, billVendorCode, nextBillNumber, numberBills } from '../utils/qboBill';
import { standardPreset } from '../utils/preset';
import { defaultRolePermissions, type RolePermissions } from '../components/fas/RolePermissions';
import { isOtherFranchise } from '../utils/other';
import { isRunDue, pacificStamp, pacificToday, scheduleZone } from '../utils/billSchedule';

type FasState = {
  franchises: Franchise[];
  companies: Company[];
  invoices: Invoice[];
  bills: Bill[];
  feeDefaults: FeeDefaults;
  billSchedule: BillSchedule;
  /** Global line items preset; a franchise without its own starts from it. */
  defaultPresetLines: PresetLine[];
  /** The latest bill schedule run (scheduled or Run now), with what it created. */
  lastScheduledRun: ScheduledRun | null;
  /** The last run of each franchise's own bill schedule, by franchise id. */
  franchiseRuns: Record<string, ScheduledRun>;
  /** Every bill run since the app opened (scheduled or Run now), newest first: the notifications list them. */
  runLog: RunLogEntry[];
  feeOverrides: FeeOverride[];
  audit: AuditEntry[];
  profile: UserProfile;
  settingsAccess: SettingsAccess;
  isAdmin: boolean;
  /** Settings → Roles & permissions: what each role may do in each module. */
  rolePermissions: RolePermissions;
  qbo: QboConnection;
};

type FasActions = {
  processInvoices: (invoiceIds: string[]) => { created: number; skipped: number };
  /** One bill per franchise for all selected invoices, summing royalty, fees and payable. */
  processInvoicesCombined: (invoiceIds: string[]) => { created: number; billIds: string[]; included: number; skipped: number };
  /**
   * Layout E Create bill: one bill for the chosen paid, unbilled invoices of a franchise, with the QuickBooks
   * fields as entered (terms, due date, memo, lines). The bill total is the sum of its lines.
   */
  createBill: (input: { franchiseId: string; invoiceIds: string[]; billDate: string; qbo: QboBillMeta }) => { billId: string | null; skipped: number };
  /**
   * Layout E Edit bill: saves the same fields as Create bill onto an existing bill. Invoices taken off the bill
   * go back to unbilled (unless another bill covers them); added ones must be paid and unbilled.
   */
  updateBill: (input: { billId: string; invoiceIds: string[]; billDate: string; qbo: QboBillMeta; number?: string }) => void;
  syncBills: (billIds: string[]) => void;
  /** Connects or disconnects the QuickBooks Online company. */
  setQboConnected: (connected: boolean) => void;
  /** Sends every bill waiting on QuickBooks (pending or failed) and stamps the sync time. */
  syncQbo: () => { sent: number };
  /** Franchise portal: the owner confirms the service on these invoices was rendered. */
  approveInvoices: (invoiceIds: string[]) => void;
  /** "Other" only: an unbilled invoice's own rates (franchise invoices follow their franchise). */
  setInvoiceRates: (invoiceId: string, rates: FeeDefaults) => void;
  /** Records that the customer paid these invoices; they leave open receivables and can be billed. */
  markInvoicesPaid: (invoiceIds: string[]) => void;
  resyncBill: (billId: string) => void;
  /** Records that the franchise has been paid for these bills (set per invoice, never per bill). */
  markBillsPaid: (billIds: string[]) => void;
  /** Approves bills for payout; already-approved bills keep their date. */
  approveBills: (billIds: string[]) => void;
  deleteBill: (billId: string) => void;
  setFeeDefaults: (next: FeeDefaults) => void;
  setBillSchedule: (next: BillSchedule) => void;
  setDefaultPresetLines: (lines: PresetLine[]) => void;
  /** Creates one bill per franchise for its remaining paid, unbilled invoices (what the schedule does on its day). */
  /** Runs the global schedule now (franchises without their own schedule), or one franchise's schedule. */
  runScheduledBills: (franchiseId?: string) => ScheduledRun;
  upsertFeeOverride: (override: Omit<FeeOverride, 'id'> & { id?: string }) => void;
  removeFeeOverride: (id: string) => void;
  /** A franchise's payment terms in days (Net 10 when never set). */
  setFranchiseTerms: (franchiseId: string, days: number) => void;
  setFranchiseBillDue: (franchiseId: string, days: number) => void;
  /** Global bill due date: days after the bill date, for franchises without their own. */
  defaultBillDueDays: number;
  setDefaultBillDueDays: (days: number) => void;
  /** The vendor a franchise's bills are made out to; undefined goes back to the franchise's own. */
  setFranchiseVendor: (franchiseId: string, vendor: Vendor | undefined) => void;
  setProfile: (profile: UserProfile) => void;
  setSettingsAccess: (access: SettingsAccess) => void;
  setIsAdmin: (isAdmin: boolean) => void;
  setRolePermissions: (next: RolePermissions) => void;
  franchiseName: (id: string) => string;
  companyName: (id: string) => string;
  getInvoice: (id: string) => Invoice | undefined;
};

/** `at` is YYYY-MM-DDTHH:MM, local time. */
export type ScheduledRun = { at: string; created: number; included: number; manual: boolean };
export type RunLogEntry = { id: string; at: number; manual: boolean; billIds: string[] };

type FasContextValue = FasState & FasActions;

const FasContext = createContext<FasContextValue | null>(null);

/** Bill IDs read BILL_<franchise>_<nn>, numbered per franchise in bill-date order. */
function billId(franchiseName: string, seq: number) {
  return `BILL_${franchiseName}_${String(seq).padStart(2, '0')}`;
}

function billSeq(id: string) {
  const m = /_(\d+)$/.exec(id);
  return m ? Number(m[1]) : 0;
}

function renumberSeedBills(bills: Bill[], franchises: Franchise[]): Bill[] {
  const nameOf = new Map(franchises.map((f) => [f.id, f.name]));
  const ordered = [...bills].sort(
    (a, b) =>
      a.franchiseId.localeCompare(b.franchiseId) ||
      a.billDate.localeCompare(b.billDate) ||
      a.id.localeCompare(b.id, undefined, { numeric: true }),
  );
  const counters = new Map<string, number>();
  const renamed = new Map<string, string>();
  for (const b of ordered) {
    const seq = (counters.get(b.franchiseId) ?? 0) + 1;
    counters.set(b.franchiseId, seq);
    renamed.set(b.id, billId(nameOf.get(b.franchiseId) ?? b.franchiseId, seq));
  }
  return bills.map((b) => ({ ...b, id: renamed.get(b.id) ?? b.id }));
}

/**
 * Demo data: the seed has every bill synced, which leaves the approval queues empty.
 * Mark each franchise's most recent bills as awaiting sync (and a couple as failed)
 * so Pending bill approvals has realistic work in it.
 */
function seedApprovalQueue(bills: Bill[]): Bill[] {
  const latestPerFranchise = new Map<string, Bill[]>();
  for (const b of [...bills].sort((a, b) => b.billDate.localeCompare(a.billDate) || b.id.localeCompare(a.id, undefined, { numeric: true }))) {
    const list = latestPerFranchise.get(b.franchiseId) ?? [];
    if (list.length < 2) list.push(b);
    latestPerFranchise.set(b.franchiseId, list);
  }
  const pending = new Set<string>();
  const failed = new Set<string>();
  [...latestPerFranchise.values()].forEach((list, i) => {
    list.forEach((b, j) => {
      if (i < 2 && j === 1) failed.add(b.id);
      else pending.add(b.id);
    });
  });
  return bills.map((b) =>
    failed.has(b.id)
      ? {
          ...b,
          status: 'failed' as const,
          // A bill goes to QuickBooks only once approved, so a failed sync is always an approved bill (sync retries on its own).
          approvedOn: b.approvedOn ?? b.billDate,
          payDate: undefined,
          errorMessage: 'QuickBooks Online rejected the bill: vendor record for this franchise is inactive.',
        }
      : pending.has(b.id)
        ? { ...b, status: 'pending' as const, payDate: undefined, errorMessage: undefined }
        : b,
  );
}

/**
 * Demo data: invoices that are fully billed and synced more than three weeks ago have been
 * paid out to the franchise. Paid status is per invoice, so every bill in the group shares it.
 */
/** Seed bills get their vendor + count numbers (FG-00012-008) in bill-date order (then by ID), keeping the list's own order. */
function numberSeedBills(bills: Bill[], franchises: Franchise[]): Bill[] {
  const ordered = [...bills].sort((a, b) => a.billDate.localeCompare(b.billDate) || a.id.localeCompare(b.id, undefined, { numeric: true }));
  const numberOf = new Map(numberBills(ordered, [], (b) => billVendorCode(b.franchiseId, franchises)).map((b) => [b.id, b.number]));
  return bills.map((b) => ({ ...b, number: numberOf.get(b.id) }));
}

function seedPaidOut(bills: Bill[]): Bill[] {
  const today = todayIso();
  const cutoff = addDays(today, -21);
  const groups = new Map<string, Bill[]>();
  for (const b of bills) {
    const key = billInvoiceIds(b).join('|');
    groups.set(key, [...(groups.get(key) ?? []), b]);
  }
  const paid = new Map<string, string>();
  for (const [key, list] of groups) {
    const planned = list.find((b) => b.installment)?.installment?.count ?? 1;
    const last = list.map((b) => b.billDate).sort().at(-1)!;
    if (list.length < planned || list.some((b) => b.status !== 'synced') || last > cutoff) continue;
    // About 1 in 6 older bills hasn't been paid yet: still awaiting approval, or approved and now overdue (seedPaymentFlow).
    if (hashOf(key) % 6 === 0) continue;
    // Paid out roughly three weeks after the last bill, never in the future.
    const paidOn = addDays(last, 24) < today ? addDays(last, 24) : addDays(today, -1);
    list.forEach((b) => paid.set(b.id, paidOn));
  }
  return bills.map((b) => (paid.has(b.id) ? { ...b, paidOn: paid.get(b.id) } : b));
}

/**
 * Demo data: where each unpaid bill stands in the approve → pay flow, so the payment states mix the way they would
 * in real use rather than every unpaid bill sitting in approval. Only bills synced to QuickBooks move on; the rules:
 * - Billed in the last 2 days: still awaiting approval.
 * - Not yet due: about 6 in 10 are approved a day or two after the bill date (ready to pay); about 2 in 10 of those
 *   single-invoice bills were then paid early, the day after approval and never after today. The rest wait.
 * - Past due: up to 12 per franchise (the most recent) were approved but not paid, so they are overdue; the rest are
 *   still awaiting approval, so they can't be overdue yet.
 * Deterministic (hashed by bill ID), so reloads show the same data.
 */
/** Demo data: how many past-due bills per franchise are approved but unpaid (so overdue). */
const OVERDUE_PER_FRANCHISE = 12;

function seedPaymentFlow(bills: Bill[], franchises: Franchise[]): Bill[] {
  const today = todayIso();
  const byId = new Map(franchises.map((f) => [f.id, f]));
  const groupSize = new Map<string, number>();
  for (const b of bills) {
    const key = billInvoiceIds(b).join('|');
    groupSize.set(key, (groupSize.get(key) ?? 0) + 1);
  }
  const overdueCount = new Map<string, number>();
  const next = new Map<string, Pick<Bill, 'approvedOn' | 'paidOn'>>();
  const candidates = bills
    .filter((b) => !b.paidOn && !b.approvedOn && b.status === 'synced')
    .sort((a, b) => a.billDate.localeCompare(b.billDate) || a.id.localeCompare(b.id, undefined, { numeric: true }));
  // The most recent past-due bills per franchise are the approved, unpaid ones (overdue by days or weeks, not months).
  const pastDue = (b: Bill) => billDueDate(b, byId.get(b.franchiseId)) < today;
  const overdueIds = new Set<string>();
  for (const b of [...candidates].reverse()) {
    if (!pastDue(b)) continue;
    const n = overdueCount.get(b.franchiseId) ?? 0;
    if (n >= OVERDUE_PER_FRANCHISE) continue;
    overdueCount.set(b.franchiseId, n + 1);
    overdueIds.add(b.id);
  }
  for (const b of candidates) {
    const h = hashOf(b.id);
    const approvedOn = [addDays(b.billDate, 1 + (h % 2)), today].sort()[0];
    if (pastDue(b)) {
      if (overdueIds.has(b.id)) next.set(b.id, { approvedOn });
      continue;
    }
    if (b.billDate > addDays(today, -2) || h % 10 >= 6) continue;
    const single = (groupSize.get(billInvoiceIds(b).join('|')) ?? 1) === 1;
    const paidOn = addDays(approvedOn, 1);
    next.set(b.id, single && h % 10 < 2 && paidOn <= today ? { approvedOn, paidOn } : { approvedOn });
  }
  return bills.map((b) => (next.has(b.id) ? { ...b, ...next.get(b.id) } : b));
}

/**
 * Demo data: the anonymized report ends on a fixed date. Shift every seed date forward so the
 * newest invoice lands today, keeping "today" and "this week" figures and paid-out dates current.
 */
const SEED_SHIFT_DAYS = (() => {
  const latest = seedInvoices.reduce((m, i) => (i.invoiceDate > m ? i.invoiceDate : m), '');
  if (!latest) return 0;
  const [y, m, d] = latest.split('-').map(Number);
  const now = centralNow();
  const days = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(y, m - 1, d)) / 86400000);
  return Math.max(0, days);
})();

/** Combined state + local sales tax by the franchise's state (demo rates). */
const SALES_TAX_PCT: Record<string, number> = { TX: 8.25, AZ: 8.6, GA: 8.9, FL: 7.5, NC: 7.25, TN: 9.55, CO: 8.81, NV: 8.38 };
const DEFAULT_SALES_TAX_PCT = 7;

/**
 * QuickBooks calculates sales tax before an invoice reaches FAS, and the amount it sends already includes it.
 * The anonymized seed has no tax, so each line's amount is split into its pre-tax price and the tax inside it
 * (tax-inclusive). Invoice totals, and so every royalty and bill, stay exactly as they were.
 */
function withSalesTax(inv: Invoice, franchises: Franchise[]): Invoice {
  const territory = inv.territory ?? franchises.find((f) => f.id === inv.franchiseId)?.territory ?? '';
  const state = /,\s*([A-Z]{2})\s*$/.exec(territory)?.[1] ?? '';
  const pct = SALES_TAX_PCT[state] ?? DEFAULT_SALES_TAX_PCT;
  return {
    ...inv,
    salesTaxPct: pct,
    lineItems: inv.lineItems.map((li) => {
      if (li.tax > 0) return li;
      const lineTotal = round2(li.quantity * li.unitPrice);
      const unitNet = round2(li.unitPrice / (1 + pct / 100));
      return { ...li, unitPrice: unitNet, tax: round2(lineTotal - li.quantity * unitNet) };
    }),
  };
}

function shiftInvoice(inv: Invoice): Invoice {
  return SEED_SHIFT_DAYS ? { ...inv, invoiceDate: addDays(inv.invoiceDate, SEED_SHIFT_DAYS), dueDate: addDays(inv.dueDate, SEED_SHIFT_DAYS) } : inv;
}

/**
 * Demo data: give every franchise some activity today. Each franchise's newest invoice that has no
 * bill yet moves to today (its due date keeps the same terms). Billed invoices keep their dates so
 * their bills still line up.
 */
function seedToday(invoices: Invoice[]): Invoice[] {
  const now = centralNow();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const newest = new Map<string, Invoice>();
  for (const inv of invoices) {
    if (inv.status !== 'unprocessed') continue;
    const cur = newest.get(inv.franchiseId);
    if (!cur || inv.invoiceDate > cur.invoiceDate) newest.set(inv.franchiseId, inv);
  }
  const ids = new Set([...newest.values()].map((i) => i.id));
  return invoices.map((inv) => {
    if (!ids.has(inv.id) || inv.invoiceDate >= today) return inv;
    const terms = Math.round((Date.parse(inv.dueDate) - Date.parse(inv.invoiceDate)) / 86400000);
    return { ...inv, invoiceDate: today, dueDate: addDays(today, terms) };
  });
}

function shiftBill(b: Bill): Bill {
  if (!SEED_SHIFT_DAYS) return b;
  return {
    ...b,
    invoiceDate: addDays(b.invoiceDate, SEED_SHIFT_DAYS),
    billDate: addDays(b.billDate, SEED_SHIFT_DAYS),
    ...(b.payDate && { payDate: addDays(b.payDate, SEED_SHIFT_DAYS) }),
  };
}

/** Small deterministic hash so the demo installment plans are stable across reloads. */
function hashOf(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function addDays(iso: string, days: number) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}


/**
 * Demo data: every source bill covers one invoice. Like a regular payout run, most of a franchise's single-invoice
 * bills are combined, in date order, into one bill over 8–15 neighbouring invoices; about 1 in 15 stays on its own.
 * Each invoice is on exactly one bill (the source has one bill per invoice; nothing splits it).
 */
function seedCombined(bills: Bill[]): Bill[] {
  // This month the busy franchise is billed daily, one bill per invoice, so its bills this month stay single.
  const now = centralNow();
  const monthStartIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  const byFranchise = new Map<string, Bill[]>();
  for (const b of bills) if (!b.installment && !(b.franchiseId === 'fr-01' && b.billDate >= monthStartIso)) byFranchise.set(b.franchiseId, [...(byFranchise.get(b.franchiseId) ?? []), b]);
  const merged = new Map<string, Bill>(); // first bill id -> combined bill
  const absorbed = new Set<string>();
  for (const list of byFranchise.values()) {
    const sorted = [...list].sort((a, b) => a.billDate.localeCompare(b.billDate) || a.id.localeCompare(b.id));
    for (let i = 0; i < sorted.length; i += 1) {
      const h = hashOf(sorted[i].invoiceId);
      if (h % 15 === 0) continue;
      const part = sorted.slice(i, i + 8 + (h % 8));
      if (part.length < 2) break;
      const size = part.length;
      const last = part[part.length - 1];
      const companyIds = [...new Set(part.map((b) => b.companyId))];
      merged.set(part[0].id, {
        ...part[0],
        invoiceIds: part.map((b) => b.invoiceId),
        companyIds,
        gross: round2(part.reduce((t, b) => t + b.gross, 0)),
        royalty: round2(part.reduce((t, b) => t + b.royalty, 0)),
        fees: round2(part.reduce((t, b) => t + b.fees, 0)),
        ...(part.some((b) => b.service) && { service: round2(part.reduce((t, b) => t + (b.service ?? 0), 0)) }),
        amount: round2(part.reduce((t, b) => t + b.amount, 0)),
        billDate: last.billDate,
        payDate: last.payDate,
      });
      part.slice(1).forEach((b) => absorbed.add(b.id));
      i += size - 1;
    }
  }
  return bills.filter((b) => !absorbed.has(b.id)).map((b) => merged.get(b.id) ?? b);
}

/** A franchise-level override has no territory, or the franchise's own territory. */
function isFranchiseLevel(o: FeeOverride, franchises: Franchise[]) {
  return !o.territory || o.territory === franchises.find((f) => f.id === o.franchiseId)?.territory;
}

/**
 * Rate hierarchy for an invoice: territory override →
 * franchise override → Global.
 */
function rateFor(
  inv: Pick<Invoice, 'franchiseId' | 'territory'>,
  overrides: FeeOverride[],
  defaults: FeeDefaults,
  franchises: Franchise[],
): FeeDefaults {
  const mine = overrides.filter((o) => o.franchiseId === inv.franchiseId);
  const territory = inv.territory ? mine.find((o) => o.territory === inv.territory && !isFranchiseLevel(o, franchises)) : undefined;
  const franchise = mine.find((o) => isFranchiseLevel(o, franchises));
  const r = territory ?? franchise ?? defaults;
  // A flat amount becomes this invoice's percent of its own total (capped at the whole invoice).
  const o = (territory ?? franchise) as FeeOverride | undefined;
  const gross = 'lineItems' in inv ? invoiceGross(inv as Invoice) : 0;
  const pct = (value: number, type?: string) =>
    type === 'amount' ? (gross > 0 ? Math.min(100, round2((value / gross) * 100 * 100) / 100) : 0) : value;
  return {
    royaltyPct: pct(r.royaltyPct, o?.royaltyType),
    feePct: pct(r.feePct, o?.feeType),
    serviceFeePct: pct(r.serviceFeePct ?? 0, o?.serviceType),
  };
}

function nextId(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

export function FasProvider({ children }: { children: ReactNode }) {
  const [rawFranchises, setFranchises] = useState(seedFranchises);
  const [defaultBillDueDays, setDefaultBillDueDays] = useState(DEFAULT_BILL_DUE_DAYS);
  /** Franchises as the app sees them: one without its own bill due date follows the global one. */
  const franchises = useMemo(
    () => rawFranchises.map((f) => (f.billDueDays === undefined ? { ...f, billDueDays: defaultBillDueDays } : f)),
    [rawFranchises, defaultBillDueDays],
  );
  const [companies] = useState(seedCompanies);
  // Invoice numbers are displayed (and exported) in uppercase everywhere.
  const [invoices, setInvoices] = useState(() =>
    // Shown as INV_123456 (the anonymized source uses a dm_ prefix).
    seedToday(seedInvoices.map(shiftInvoice)).map((inv) => withSalesTax({ ...inv, number: inv.number.toUpperCase().replace(/^DM_/, 'INV_') }, seedFranchises)),
  );
  const [bills, setBills] = useState(() => numberSeedBills(seedPaymentFlow(seedPaidOut(seedApprovalQueue(renumberSeedBills(seedCombined(seedBills.map(shiftBill)), seedFranchises))), seedFranchises), seedFranchises));
  const [feeDefaults, setFeeDefaultsState] = useState(seedFeeDefaults);
  const [billSchedule, setBillSchedule] = useState<BillSchedule>(() => ({
    occurrence: 'weekly',
    weekday: 3,
    weekdays: [3],
    monthDay: 1,
    startDate: pacificToday(),
    time: '09:00',
  }));
  const [defaultPresetLines, setDefaultPresetLines] = useState<PresetLine[]>(() => standardPreset());
  const [lastScheduledRun, setLastScheduledRun] = useState<ScheduledRun | null>(null);
  const [franchiseRuns, setFranchiseRuns] = useState<Record<string, ScheduledRun>>({});
  const [runLog, setRunLog] = useState<RunLogEntry[]>([]);
  const [feeOverrides, setFeeOverrides] = useState(seedFeeOverrides);
  const [audit, setAudit] = useState(seedAudit);
  const [storedProfile, setProfileState] = useState(seedProfile);
  // A demo account (Tayyab, Scott) is who is signed in: its name and email appear everywhere the profile does
  // (the dashboard greeting, audit entries), instead of the default Home Office profile.
  const { session } = useAuth();
  const profile = useMemo<UserProfile>(
    () => (session?.name ? { name: session.name, email: session.email, role: session.title ?? storedProfile.role } : storedProfile),
    [session, storedProfile],
  );
  const [settingsAccess, setSettingsAccess] = useState<SettingsAccess>('write');
  const [isAdmin, setIsAdmin] = useState(true);
  const [rolePermissions, setRolePermissions] = useState<RolePermissions>(defaultRolePermissions);
  const [qbo, setQbo] = useState<QboConnection>(() => ({ connected: true, company: 'Pure Air Franchise LLC', lastSync: new Date(Date.now() - 2 * 3600_000).toISOString() }));

  const franchiseName = useCallback(
    (id: string) => franchises.find((f) => f.id === id)?.name ?? (isOtherFranchise(id) ? 'Other' : id),
    [franchises],
  );
  const companyName = useCallback(
    (id: string) => companies.find((c) => c.id === id)?.name ?? id,
    [companies],
  );
  const getInvoice = useCallback((id: string) => invoices.find((i) => i.id === id), [invoices]);

  const pushAudit = useCallback((scope: string, before: FeeDefaults, after: FeeDefaults) => {
    setAudit((prev) => [
      {
        id: nextId('aud'),
        at: new Date().toISOString(),
        who: profile.name,
        scope,
        before,
        after,
      },
      ...prev,
    ]);
  }, [profile.name]);

  /** An activity that isn't a rate change, written out (an invoice approved, a QuickBooks sync). */
  const logActivity = useCallback(
    (scope: string, note: string) => {
      const none = { royaltyPct: 0, feePct: 0 };
      setAudit((prev) => [{ id: nextId('aud'), at: new Date().toISOString(), who: profile.name, scope, before: none, after: none, note }, ...prev]);
    },
    [profile.name],
  );

  /**
   * Push a new rate set down the hierarchy: every franchise's shown rate, and every invoice
   * that is not billed yet. Invoices can't be edited one by one. Bills are never touched.
   */
  const applyRates = useCallback(
    (overrides: FeeOverride[], defaults: FeeDefaults) => {
      // A franchise shows its percent rates; a rate set as a flat amount keeps the franchise's previous percent.
      setFranchises((prev) =>
        prev.map((f) => {
          const r = rateFor({ franchiseId: f.id }, overrides, defaults, prev);
          const o = overrides.find((x) => x.franchiseId === f.id && isFranchiseLevel(x, prev));
          return {
            ...f,
            royaltyPct: o?.royaltyType === 'amount' ? f.royaltyPct : r.royaltyPct,
            feePct: o?.feeType === 'amount' ? f.feePct : r.feePct,
            serviceFeePct: o?.serviceType === 'amount' ? f.serviceFeePct : r.serviceFeePct,
          };
        }),
      );
      setInvoices((prev) =>
        prev.map((inv) =>
          // "Other" invoices have no franchise rates; theirs are set one by one (setInvoiceRates).
          inv.status === 'processed' || isOtherFranchise(inv.franchiseId) ? inv : { ...inv, ...rateFor(inv, overrides, defaults, franchises) },
        ),
      );
    },
    [franchises],
  );

  /** "Other" only: sets an unbilled invoice's own royalty, territory and service rates. */
  const setInvoiceRates = useCallback((invoiceId: string, rates: FeeDefaults) => {
    setInvoices((prev) =>
      prev.map((inv) =>
        inv.id === invoiceId && isOtherFranchise(inv.franchiseId) && inv.status !== 'processed'
          ? { ...inv, royaltyPct: rates.royaltyPct, feePct: rates.feePct, serviceFeePct: rates.serviceFeePct ?? 0 }
          : inv,
      ),
    );
  }, []);

  const markInvoicesPaid = useCallback((invoiceIds: string[]) => {
    const ids = new Set(invoiceIds);
    setInvoices((prev) => prev.map((inv) => (ids.has(inv.id) && inv.paidStatus !== 'paid' ? { ...inv, paidStatus: 'paid' } : inv)));
  }, []);

  const processInvoices = useCallback(
    (invoiceIds: string[]) => {
      const today = todayIso();
      let skipped = 0;
      const newBills: Bill[] = [];
      const processedSet = new Set<string>();
      // Continue each franchise's bill numbering from its highest existing number.
      const nextSeq = new Map<string, number>();
      for (const b of bills) nextSeq.set(b.franchiseId, Math.max(nextSeq.get(b.franchiseId) ?? 0, billSeq(b.id)));
      const franchiseNameOf = (id: string) => franchises.find((f) => f.id === id)?.name ?? id;

      for (const id of invoiceIds) {
        const inv = invoices.find((i) => i.id === id);
        if (!inv) {
          skipped += 1;
          continue;
        }
        if (inv.status === 'processed' || inv.paidStatus !== 'paid') {
          skipped += 1;
          continue;
        }
        const gross = invoiceGross(inv);
        const { royalty, fees, service, payable } = computePayable(gross, inv.royaltyPct, inv.feePct, inv.serviceFeePct);
        const seq = (nextSeq.get(inv.franchiseId) ?? 0) + 1;
        nextSeq.set(inv.franchiseId, seq);
        newBills.push({
          id: billId(franchiseNameOf(inv.franchiseId), seq),
          invoiceId: inv.id,
          franchiseId: inv.franchiseId,
          companyId: inv.companyId,
          amount: payable,
          royalty,
          fees,
          ...(service > 0 && { service }),
          gross,
          status: 'pending',
          invoiceDate: inv.invoiceDate,
          billDate: today,
        });
        processedSet.add(inv.id);
      }

      if (processedSet.size) {
        setInvoices((prev) =>
          prev.map((inv) => (processedSet.has(inv.id) ? { ...inv, status: 'processed' } : inv)),
        );
        const numbered = numberBills(newBills, bills, (b) => billVendorCode(b.franchiseId, franchises));
        setBills((prev) => [...numbered, ...prev]);
      }

      return { created: newBills.length, skipped };
    },
    [invoices, bills, franchises],
  );

  const processInvoicesCombined = useCallback(
    (invoiceIds: string[]) => {
      const today = todayIso();
      const eligible = invoiceIds
        .map((id) => invoices.find((i) => i.id === id))
        .filter((inv): inv is Invoice => !!inv && inv.status !== 'processed' && inv.paidStatus === 'paid');
      const skipped = invoiceIds.length - eligible.length;
      if (!eligible.length) return { created: 0, billIds: [], included: 0, skipped };

      const byFranchise = new Map<string, Invoice[]>();
      for (const inv of eligible) byFranchise.set(inv.franchiseId, [...(byFranchise.get(inv.franchiseId) ?? []), inv]);

      const nextSeq = new Map<string, number>();
      for (const b of bills) nextSeq.set(b.franchiseId, Math.max(nextSeq.get(b.franchiseId) ?? 0, billSeq(b.id)));

      const newBills: Bill[] = [];
      for (const [franchiseId, group] of byFranchise) {
        const sorted = [...group].sort((a, b) => a.invoiceDate.localeCompare(b.invoiceDate));
        let gross = 0;
        let royalty = 0;
        let fees = 0;
        let service = 0;
        let payable = 0;
        for (const inv of sorted) {
          const g = invoiceGross(inv);
          const p = computePayable(g, inv.royaltyPct, inv.feePct, inv.serviceFeePct);
          gross += g;
          royalty += p.royalty;
          fees += p.fees;
          service += p.service;
          payable += p.payable;
        }
        const seq = (nextSeq.get(franchiseId) ?? 0) + 1;
        nextSeq.set(franchiseId, seq);
        const companyIds = Array.from(new Set(sorted.map((i) => i.companyId)));
        newBills.push({
          id: billId(franchises.find((f) => f.id === franchiseId)?.name ?? franchiseId, seq),
          invoiceId: sorted[0].id,
          invoiceIds: sorted.map((i) => i.id),
          franchiseId,
          companyId: companyIds[0],
          companyIds,
          gross: round2(gross),
          royalty: round2(royalty),
          fees: round2(fees),
          ...(service > 0 && { service: round2(service) }),
          amount: round2(payable),
          status: 'pending',
          invoiceDate: sorted[0].invoiceDate,
          billDate: today,
        });
      }

      const done = new Set(eligible.map((i) => i.id));
      setInvoices((prev) => prev.map((inv) => (done.has(inv.id) ? { ...inv, status: 'processed' } : inv)));
      const numbered = numberBills(newBills, bills, (b) => billVendorCode(b.franchiseId, franchises));
      setBills((prev) => [...numbered, ...prev]);
      return { created: newBills.length, billIds: newBills.map((b) => b.id), included: eligible.length, skipped };
    },
    [invoices, bills, franchises],
  );

  /** Franchise-level overrides that carry their own bill schedule. */
  const ownSchedules = useMemo(
    () => feeOverrides.filter((o): o is FeeOverride & { billSchedule: BillSchedule } => !!o.billSchedule && isFranchiseLevel(o, franchises)),
    [feeOverrides, franchises],
  );

  /**
   * One bill per franchise for every remaining paid, unbilled invoice ("Other" invoices have no vendor to bill).
   * The global run covers franchises without their own schedule; a franchise run covers only that franchise.
   */
  const runBills = useCallback(
    (manual: boolean, franchiseId?: string): ScheduledRun => {
      const own = new Set(ownSchedules.map((o) => o.franchiseId));
      const remaining = invoices
        .filter((i) => i.status !== 'processed' && i.paidStatus === 'paid' && !isOtherFranchise(i.franchiseId))
        .filter((i) => (franchiseId ? i.franchiseId === franchiseId : !own.has(i.franchiseId)))
        .map((i) => i.id);
      const { created, included, billIds } = processInvoicesCombined(remaining);
      const now = Date.now();
      setRunLog((prev) => [{ id: `run-${now}-${franchiseId ?? 'all'}`, at: now, manual, billIds }, ...prev]);
      const zone = scheduleZone(franchiseId ? ownSchedules.find((o) => o.franchiseId === franchiseId)?.billSchedule : billSchedule);
      const run = { at: pacificStamp(new Date(), zone), created, included, manual };
      if (franchiseId) setFranchiseRuns((prev) => ({ ...prev, [franchiseId]: run }));
      else setLastScheduledRun(run);
      return run;
    },
    [invoices, processInvoicesCombined, ownSchedules, billSchedule],
  );
  const runScheduledBills = useCallback((franchiseId?: string) => runBills(true, franchiseId), [runBills]);

  // Each schedule runs once at each run time: checked whenever one changes and every minute (for a day rollover).
  // The ref keeps React's dev double-invoke, or a stale render, from running the same time twice.
  const ranOn = useRef<Record<string, string>>({});
  // The demo data already includes every run up to now, so a run that was due before the app opened counts as
  // done: opening the app on a run day doesn't bill the invoices still waiting. Runs that come due later do run.
  const primed = useRef(false);
  const checkSchedule = useRef(() => {});
  useEffect(() => {
    checkSchedule.current = () => {
      const priming = !primed.current;
      primed.current = true;
      const due = (key: string, schedule: BillSchedule, lastAt: string | undefined) => {
        const last = [lastAt ?? null, ranOn.current[key] ?? null].filter(Boolean).sort().pop() ?? null;
        if (!isRunDue(schedule, last)) return false;
        ranOn.current[key] = pacificStamp(new Date(), scheduleZone(schedule));
        return !priming;
      };
      for (const o of ownSchedules) if (due(o.franchiseId, o.billSchedule, franchiseRuns[o.franchiseId]?.at)) runBills(false, o.franchiseId);
      if (due('global', billSchedule, lastScheduledRun?.at)) runBills(false);
    };
  });
  useEffect(() => {
    checkSchedule.current();
  }, [billSchedule, ownSchedules]);
  useEffect(() => {
    const t = window.setInterval(() => checkSchedule.current(), 60_000);
    return () => window.clearInterval(t);
  }, []);

  const createBill = useCallback(
    ({ franchiseId, invoiceIds, billDate, qbo }: { franchiseId: string; invoiceIds: string[]; billDate: string; qbo: QboBillMeta }) => {
      const eligible = invoiceIds
        .map((id) => invoices.find((i) => i.id === id))
        .filter((inv): inv is Invoice => !!inv && inv.franchiseId === franchiseId && inv.status !== 'processed' && inv.paidStatus === 'paid')
        .sort((a, b) => a.invoiceDate.localeCompare(b.invoiceDate));
      const skipped = invoiceIds.length - eligible.length;
      if (!eligible.length) return { billId: null, skipped };
      let gross = 0;
      let royalty = 0;
      let fees = 0;
      let service = 0;
      for (const inv of eligible) {
        const p = computePayable(invoiceGross(inv), inv.royaltyPct, inv.feePct, inv.serviceFeePct);
        gross += p.gross;
        royalty += p.royalty;
        fees += p.fees;
        service += p.service;
      }
      const seq = bills.filter((b) => b.franchiseId === franchiseId).reduce((m, b) => Math.max(m, billSeq(b.id)), 0) + 1;
      const id = billId(franchises.find((f) => f.id === franchiseId)?.name ?? franchiseId, seq);
      const companyIds = Array.from(new Set(eligible.map((i) => i.companyId)));
      const bill: Bill = {
        id,
        invoiceId: eligible[0].id,
        ...(eligible.length > 1 && { invoiceIds: eligible.map((i) => i.id), companyIds }),
        franchiseId,
        companyId: companyIds[0],
        gross: round2(gross),
        royalty: round2(royalty),
        fees: round2(fees),
        ...(service > 0 && { service: round2(service) }),
        amount: round2(qbo.lines.reduce((t, l) => t + l.amount, 0)),
        status: 'pending',
        invoiceDate: eligible[0].invoiceDate,
        billDate,
        number: nextBillNumber(bills, billVendorCode(franchiseId, franchises)),
        qbo,
      };
      const done = new Set(eligible.map((i) => i.id));
      setInvoices((prev) => prev.map((inv) => (done.has(inv.id) ? { ...inv, status: 'processed' } : inv)));
      setBills((prev) => [bill, ...prev]);
      return { billId: id, skipped };
    },
    [invoices, bills, franchises],
  );

  const updateBill = useCallback(
    ({ billId: id, invoiceIds, billDate, qbo, number }: { billId: string; invoiceIds: string[]; billDate: string; qbo: QboBillMeta; number?: string }) => {
      const bill = bills.find((b) => b.id === id);
      if (!bill) return;
      const own = new Set(billInvoiceIds(bill));
      const eligible = invoiceIds
        .map((iid) => invoices.find((i) => i.id === iid))
        .filter((inv): inv is Invoice => !!inv && inv.franchiseId === bill.franchiseId && inv.paidStatus === 'paid' && (own.has(inv.id) || inv.status !== 'processed'))
        .sort((a, b) => a.invoiceDate.localeCompare(b.invoiceDate));
      if (!eligible.length) return;
      // Invoices already on the bill keep their share of its figures (an installment bill covers only part of its
      // invoice); invoices added in the edit count in full.
      const ownGross = invoices.filter((i) => own.has(i.id)).reduce((t, i) => t + invoiceGross(i), 0);
      let gross = 0;
      let royalty = 0;
      let fees = 0;
      let service = 0;
      for (const inv of eligible) {
        if (own.has(inv.id) && ownGross > 0) {
          const share = invoiceGross(inv) / ownGross;
          gross += bill.gross * share;
          royalty += bill.royalty * share;
          fees += bill.fees * share;
          service += (bill.service ?? 0) * share;
          continue;
        }
        const p = computePayable(invoiceGross(inv), inv.royaltyPct, inv.feePct, inv.serviceFeePct);
        gross += p.gross;
        royalty += p.royalty;
        fees += p.fees;
        service += p.service;
      }
      const companyIds = Array.from(new Set(eligible.map((i) => i.companyId)));
      const next: Bill = {
        ...bill,
        invoiceId: eligible[0].id,
        invoiceIds: eligible.length > 1 ? eligible.map((i) => i.id) : undefined,
        companyId: companyIds[0],
        companyIds: eligible.length > 1 ? companyIds : undefined,
        gross: round2(gross),
        royalty: round2(royalty),
        fees: round2(fees),
        service: service > 0 ? round2(service) : undefined,
        amount: round2(qbo.lines.reduce((t, l) => t + l.amount, 0)),
        invoiceDate: eligible[0].invoiceDate,
        billDate,
        qbo,
        ...(number && { number }),
      };
      const kept = new Set(eligible.map((i) => i.id));
      // Invoices dropped from this bill go back to unbilled unless another bill still covers them.
      const otherBilled = new Set(bills.filter((b) => b.id !== id).flatMap((b) => billInvoiceIds(b)));
      setBills((prev) => prev.map((b) => (b.id === id ? next : b)));
      setInvoices((prev) =>
        prev.map((inv) => {
          if (kept.has(inv.id)) return inv.status === 'processed' ? inv : { ...inv, status: 'processed' };
          if (own.has(inv.id) && !otherBilled.has(inv.id)) return { ...inv, status: 'unprocessed' };
          return inv;
        }),
      );
    },
    [invoices, bills],
  );

  const syncBills = useCallback((billIds: string[]) => {
    const today = todayIso();
    setBills((prev) =>
      prev.map((b) => {
        if (!billIds.includes(b.id)) return b;
        if (b.status === 'synced') return b;
        // Deterministic mock: bills ending with even char fail once unless already failed then succeed on sync
        const fail = b.status === 'pending' && b.id.charCodeAt(b.id.length - 1) % 2 === 0;
        if (fail) {
          return {
            ...b,
            status: 'failed',
            errorMessage: 'QuickBooks Online timed out while creating the bill. Check your connection and try again.',
          };
        }
        return {
          ...b,
          status: 'synced',
          errorMessage: undefined,
          payDate: b.payDate ?? today,
        };
      }),
    );
  }, []);

  const setQboConnected = useCallback(
    (connected: boolean) => {
      setQbo((q) => ({ ...q, connected }));
      logActivity('QuickBooks', connected ? `Connected ${qbo.company}` : `Disconnected ${qbo.company}`);
    },
    [logActivity, qbo.company],
  );

  const syncQbo = useCallback(() => {
    const ids = bills.filter((b) => b.status === 'pending' || b.status === 'failed').map((b) => b.id);
    syncBills(ids);
    setQbo((q) => ({ ...q, lastSync: new Date().toISOString() }));
    logActivity('QuickBooks', `Synced ${ids.length} ${ids.length === 1 ? 'bill' : 'bills'}`);
    return { sent: ids.length };
  }, [bills, syncBills, logActivity]);

  const approveInvoices = useCallback(
    (invoiceIds: string[]) => {
      const ids = new Set(invoiceIds);
      const today = todayIso();
      const fresh = invoices.filter((i) => ids.has(i.id) && !i.ownerApprovedOn);
      if (!fresh.length) return;
      setInvoices((prev) => prev.map((i) => (ids.has(i.id) && !i.ownerApprovedOn ? { ...i, ownerApprovedOn: today, ownerApprovedBy: profile.name } : i)));
      const byFranchise = new Map<string, string[]>();
      for (const i of fresh) byFranchise.set(i.franchiseId, [...(byFranchise.get(i.franchiseId) ?? []), i.number]);
      for (const [fid, nums] of byFranchise) logActivity(franchiseName(fid), `Approved invoice${nums.length === 1 ? '' : 's'} ${nums.join(', ')}`);
    },
    [invoices, profile.name, logActivity, franchiseName],
  );

  const resyncBill = useCallback((billId: string) => {
    const today = todayIso();
    setBills((prev) =>
      prev.map((b) =>
        b.id === billId
          ? { ...b, status: 'synced', errorMessage: undefined, payDate: b.payDate ?? today }
          : b,
      ),
    );
  }, []);

  const markBillsPaid = useCallback((billIds: string[]) => {
    const today = todayIso();
    const ids = new Set(billIds);
    setBills((prev) => prev.map((b) => (ids.has(b.id) && !b.paidOn ? { ...b, paidOn: today } : b)));
  }, []);

  const approveBills = useCallback((billIds: string[]) => {
    const today = todayIso();
    const ids = new Set(billIds);
    setBills((prev) => prev.map((b) => (ids.has(b.id) && !b.approvedOn ? { ...b, approvedOn: today } : b)));
  }, []);

  const deleteBill = useCallback(
    (billId: string) => {
      const bill = bills.find((b) => b.id === billId);
      if (!bill) return;
      setBills((prev) => prev.filter((b) => b.id !== billId));
      // An invoice stays processed while another installment bill still covers it.
      const stillBilled = new Set(
        bills.filter((b) => b.id !== billId).flatMap((b) => billInvoiceIds(b)),
      );
      setInvoices((invs) =>
        invs.map((inv) =>
          billInvoiceIds(bill).includes(inv.id) && !stillBilled.has(inv.id) ? { ...inv, status: 'unprocessed' } : inv,
        ),
      );
    },
    [bills],
  );

  // Audit entries are written outside state updaters so React's dev double-invoke can't log them twice.
  const setFeeDefaults = useCallback(
    (next: FeeDefaults) => {
      pushAudit('Global', feeDefaults, next);
      setFeeDefaultsState(next);
      applyRates(feeOverrides, next);
    },
    [feeDefaults, feeOverrides, pushAudit, applyRates],
  );

  const upsertFeeOverride = useCallback(
    (override: Omit<FeeOverride, 'id'> & { id?: string }) => {
      // Without an id, a franchise-level change updates that franchise's existing franchise-level override.
      const existing = override.id
        ? feeOverrides.find((o) => o.id === override.id)
        : !override.territory
          ? feeOverrides.find((o) => o.franchiseId === override.franchiseId && isFranchiseLevel(o, franchises))
          : undefined;
      const franchise = franchises.find((f) => f.id === override.franchiseId);
      // The audit log names just the franchise, never its location.
      const scope = franchise?.name ?? override.franchiseId;
      const before = existing
        ? { royaltyPct: existing.royaltyPct, feePct: existing.feePct }
        : { royaltyPct: feeDefaults.royaltyPct, feePct: feeDefaults.feePct };
      pushAudit(scope, before, { royaltyPct: override.royaltyPct, feePct: override.feePct });
      const newId = existing ? existing.id : nextId('fo');
      const nextOverrides = existing
        ? feeOverrides.map((o) =>
            o.id === existing.id
              ? {
                  ...o,
                  royaltyPct: override.royaltyPct,
                  feePct: override.feePct,
                  serviceFeePct: override.serviceFeePct ?? o.serviceFeePct,
                  territory: override.territory ?? o.territory,
                  presetLines: override.presetLines ?? o.presetLines,
                  // Saving without a schedule (back to the global one) clears it.
                  billSchedule: 'billSchedule' in override ? override.billSchedule : o.billSchedule,
                  royaltyType: override.royaltyType ?? o.royaltyType,
                  feeType: override.feeType ?? o.feeType,
                  serviceType: override.serviceType ?? o.serviceType,
                }
              : o,
          )
        : [...feeOverrides, { ...override, id: newId }];
      setFeeOverrides(nextOverrides);
      applyRates(nextOverrides, feeDefaults);
    },
    [feeDefaults, feeOverrides, franchises, pushAudit, applyRates],
  );

  const setFranchiseTerms = useCallback((franchiseId: string, days: number) => {
    setFranchises((prev) => prev.map((f) => (f.id === franchiseId ? { ...f, termsDays: days } : f)));
  }, []);
  const setFranchiseBillDue = useCallback((franchiseId: string, days: number) => {
    setFranchises((prev) => prev.map((f) => (f.id === franchiseId ? { ...f, billDueDays: days } : f)));
  }, []);
  const setFranchiseVendor = useCallback((franchiseId: string, vendor: Vendor | undefined) => {
    setFranchises((prev) => prev.map((f) => (f.id === franchiseId ? { ...f, vendor } : f)));
  }, []);

  const removeFeeOverride = useCallback(
    (id: string) => {
      const nextOverrides = feeOverrides.filter((o) => o.id !== id);
      setFeeOverrides(nextOverrides);
      applyRates(nextOverrides, feeDefaults);
    },
    [feeOverrides, feeDefaults, applyRates],
  );

  const value = useMemo<FasContextValue>(
    () => ({
      franchises,
      defaultBillDueDays,
      setDefaultBillDueDays,
      companies,
      invoices,
      bills,
      feeDefaults,
      billSchedule,
      defaultPresetLines,
      lastScheduledRun,
      franchiseRuns,
      runLog,
      feeOverrides,
      audit,
      profile,
      settingsAccess,
      isAdmin,
      rolePermissions,
      qbo,
      setQboConnected,
      syncQbo,
      approveInvoices,
      processInvoices,
      processInvoicesCombined,
      createBill,
      updateBill,
      setInvoiceRates,
      markInvoicesPaid,
      syncBills,
      resyncBill,
      markBillsPaid,
      approveBills,
      deleteBill,
      setFeeDefaults,
      setBillSchedule,
      setDefaultPresetLines,
      runScheduledBills,
      upsertFeeOverride,
      removeFeeOverride,
      setFranchiseTerms,
      setFranchiseBillDue,
      setFranchiseVendor,
      setProfile: setProfileState,
      setSettingsAccess,
      setIsAdmin,
      setRolePermissions,
      franchiseName,
      companyName,
      getInvoice,
    }),
    [
      franchises,
      defaultBillDueDays,
      companies,
      invoices,
      bills,
      feeDefaults,
      billSchedule,
      defaultPresetLines,
      lastScheduledRun,
      franchiseRuns,
      runLog,
      feeOverrides,
      audit,
      profile,
      settingsAccess,
      isAdmin,
      rolePermissions,
      qbo,
      setQboConnected,
      syncQbo,
      approveInvoices,
      markBillsPaid,
      approveBills,
      processInvoices,
      processInvoicesCombined,
      createBill,
      updateBill,
      setInvoiceRates,
      markInvoicesPaid,
      syncBills,
      resyncBill,
      deleteBill,
      setFeeDefaults,
      setBillSchedule,
      setDefaultPresetLines,
      runScheduledBills,
      upsertFeeOverride,
      removeFeeOverride,
      setFranchiseTerms,
      setFranchiseBillDue,
      setFranchiseVendor,
      franchiseName,
      companyName,
      getInvoice,
    ],
  );

  return <FasContext.Provider value={value}>{children}</FasContext.Provider>;
}

export function useFas() {
  const ctx = useContext(FasContext);
  if (!ctx) throw new Error('useFas must be used within FasProvider');
  return ctx;
}
