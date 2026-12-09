import type {
  AuditEntry,
  Bill,
  Company,
  FeeDefaults,
  FeeOverride,
  Franchise,
  Invoice,
  UserProfile,
} from '../types/fas';
import {
  reportBills,
  reportCompanies,
  reportFeeOverrides,
  reportFranchises,
  reportInvoices,
} from './transactionSeed';
import { otherCompanies, otherFranchise, otherInvoices } from './otherSeed';
import { busyFranchiseInvoices, extraCompanies, paidAndBilled } from './franchiseVolume';

/**
 * Seed data comes from the anonymized QuickBooks Transaction Report
 * (see ./transactionSeed.ts — regenerated from the xlsx export).
 */
/** Made-up legal names for the franchise vendors (as QuickBooks lists them: "FG-00002 Corner Air Solutions LLC"). */
const VENDOR_NAMES: Record<string, string> = {
  'fr-01': 'Lone Star Air Filter Services LLC',
  'fr-02': 'Corner Air Solutions LLC',
  'fr-03': 'Desert Breeze Filter Co. LLC',
  'fr-04': 'Peachtree Clean Air LLC',
  'fr-05': 'Gulf Coast Filter Services LLC',
  'fr-06': 'Queen City Air Care LLC',
  'fr-07': 'Music City Filter Services LLC',
  'fr-08': 'Front Range Air Solutions LLC',
  'fr-09': 'Sunshine Filter Services LLC',
  'fr-10': 'Alamo Air Filter Services LLC',
  'fr-11': 'Triangle Clean Air LLC',
  'fr-12': 'Silver State Air Filter Services LLC',
  'fr-13': 'Filtergo Test Franchise LLC',
};

export const franchises: Franchise[] = reportFranchises.map((f) => ({ ...f, vendorName: f.vendorName ?? VENDOR_NAMES[f.id] }));
export const companies: Company[] = [...reportCompanies, ...extraCompanies, ...otherCompanies];
/** The report's invoices plus the busy franchise's fuller months, paid and billed the way they would be. */
/**
 * Demo data: no invoice or line is negative. A discount line is folded into the invoice's largest line (the invoice
 * total, and so its bill, stays the same); an invoice that is only a discount, and on no bill, is left out.
 */
function withoutNegatives(invoices: Invoice[], bills: Bill[]): Invoice[] {
  const billed = new Set(bills.flatMap((b) => [b.invoiceId, ...(b.invoiceIds ?? [])]));
  const total = (l: Invoice['lineItems'][number]) => l.quantity * l.unitPrice;
  return invoices.flatMap((inv) => {
    const discount = inv.lineItems.filter((l) => total(l) < 0).reduce((s, l) => s + total(l), 0);
    if (!discount) return [inv];
    const rest = inv.lineItems.filter((l) => total(l) >= 0);
    const largest = rest.reduce<Invoice['lineItems'][number] | undefined>((m, l) => (!m || total(l) > total(m) ? l : m), undefined);
    if (!largest || total(largest) + discount <= 0) return billed.has(inv.id) ? [inv] : [];
    const price = Math.round(((total(largest) + discount) / largest.quantity) * 100) / 100;
    return [{ ...inv, lineItems: rest.map((l) => (l === largest ? { ...l, unitPrice: price } : l)) }];
  });
}
const cleanInvoices = withoutNegatives(reportInvoices, reportBills);

/** The seed's last day, across every source; the store shifts it to today. */
const SEED_LAST_DAY = [...cleanInvoices, ...otherInvoices].reduce((m, i) => (i.invoiceDate > m ? i.invoiceDate : m), '');
const flowed = paidAndBilled([...cleanInvoices, ...busyFranchiseInvoices(cleanInvoices, reportCompanies, SEED_LAST_DAY)], reportBills, SEED_LAST_DAY);
/** Includes the sample "Other" invoices (no franchise). */
export const seedInvoices: Invoice[] = [...flowed.invoices, ...otherInvoices];
/** Layout E's last franchise menu entry; kept out of `franchises` so settings, reports and the dashboard stay franchise-only. */
export { otherFranchise };
export const seedBills: Bill[] = flowed.bills;

export const seedFeeDefaults: FeeDefaults = { royaltyPct: 25, feePct: 0 };

export const seedFeeOverrides: FeeOverride[] = reportFeeOverrides;

export const seedAudit: AuditEntry[] = [
  {
    id: 'aud-1',
    at: '2026-11-01T14:22:00Z',
    who: 'Daniel Mercer',
    scope: 'Global',
    before: { royaltyPct: 20, feePct: 3 },
    after: { royaltyPct: 25, feePct: 0 },
  },
  {
    id: 'aud-2',
    at: '2026-10-18T09:05:00Z',
    who: 'Priya Shah',
    scope: 'FG0002',
    before: { royaltyPct: 25, feePct: 0 },
    after: { royaltyPct: 15, feePct: 0 },
  },
  {
    id: 'aud-3',
    at: '2026-09-04T16:40:00Z',
    who: 'Daniel Mercer',
    scope: 'FG0003',
    before: { royaltyPct: 25, feePct: 0 },
    after: { royaltyPct: 15, feePct: 0 },
  },
];

export const seedProfile: UserProfile = {
  name: 'Daniel Mercer',
  email: 'daniel.mercer@pureairfranchise.com',
  role: 'Home Officer',
};
