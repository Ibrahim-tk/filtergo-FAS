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
export const companies: Company[] = reportCompanies;
export const seedInvoices: Invoice[] = reportInvoices;
export const seedBills: Bill[] = reportBills;

export const seedFeeDefaults: FeeDefaults = { royaltyPct: 25, feePct: 0 };

export const seedFeeOverrides: FeeOverride[] = reportFeeOverrides;

export const seedAudit: AuditEntry[] = [
  {
    id: 'aud-1',
    at: '2026-11-01T14:22:00Z',
    who: 'Daniel Mercer',
    scope: 'Brand-wide defaults',
    before: { royaltyPct: 20, feePct: 3 },
    after: { royaltyPct: 25, feePct: 0 },
  },
  {
    id: 'aud-2',
    at: '2026-10-18T09:05:00Z',
    who: 'Priya Shah',
    scope: 'FA0002 / Houston, TX',
    before: { royaltyPct: 25, feePct: 0 },
    after: { royaltyPct: 15, feePct: 0 },
  },
  {
    id: 'aud-3',
    at: '2026-09-04T16:40:00Z',
    who: 'Daniel Mercer',
    scope: 'FA0003 / Phoenix, AZ',
    before: { royaltyPct: 25, feePct: 0 },
    after: { royaltyPct: 15, feePct: 0 },
  },
];

export const seedProfile: UserProfile = {
  name: 'Daniel Mercer',
  email: 'daniel.mercer@pureairfranchise.com',
  role: 'Home Officer',
};
