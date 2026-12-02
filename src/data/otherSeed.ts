import type { Company, Franchise, Invoice } from '../types/fas';
import { OTHER_FRANCHISE_ID } from '../utils/other';

/**
 * Sample data for "Other": invoices that belong to no franchise (sample records, in the same shape as the
 * QuickBooks seed). They carry no franchise rates; royalty and fees are set per invoice, starting at 0%.
 */
export const otherFranchise: Franchise = {
  id: OTHER_FRANCHISE_ID,
  name: 'Other',
  territory: '',
  royaltyPct: 0,
  feePct: 0,
  serviceFeePct: 0,
  isOther: true,
};

export const otherCompanies: Company[] = [
  { id: 'co-other-1', franchiseId: OTHER_FRANCHISE_ID, name: 'Walk-in Customer' },
  { id: 'co-other-2', franchiseId: OTHER_FRANCHISE_ID, name: 'Online Store Order' },
  { id: 'co-other-3', franchiseId: OTHER_FRANCHISE_ID, name: 'Riverside Dental Group' },
  { id: 'co-other-4', franchiseId: OTHER_FRANCHISE_ID, name: 'Pine Hills HOA' },
  { id: 'co-other-5', franchiseId: OTHER_FRANCHISE_ID, name: 'Metro Transit Depot' },
];

type Row = [number: string, company: number, date: string, paid: boolean, description: string, unitPrice: number, quantity?: number];

const ROWS: Row[] = [
  ['904118', 1, '2026-11-28', true, 'Filter Replacement - 20x25x1', 45],
  ['906552', 2, '2026-11-26', true, 'Filter Replacement - 16x25x2', 60, 2],
  ['907731', 3, '2026-11-24', true, 'HVAC Filter Service', 180],
  ['909204', 4, '2026-11-21', false, 'Filter Replacement - 20x20x1', 40, 3],
  ['911870', 5, '2026-11-19', true, 'Commercial Filter Change', 295],
  ['913345', 1, '2026-11-17', true, 'Filter Replacement - 14x20x1', 35],
  ['915062', 2, '2026-11-14', false, 'Filter Replacement - 16x20x1', 38, 2],
  ['916418', 3, '2026-11-12', true, 'HVAC Filter Service', 180],
  ['918790', 4, '2026-11-10', true, 'Filter Replacement - 20x25x4', 72, 2],
  ['920135', 5, '2026-11-06', true, 'Commercial Filter Change', 295],
  ['921987', 1, '2026-11-03', false, 'Filter Replacement - 16x25x1', 42],
  ['923456', 2, '2026-10-30', true, 'Filter Replacement - 20x25x1', 45, 4],
  ['925610', 3, '2026-10-27', true, 'HVAC Filter Service', 180],
  ['927083', 4, '2026-10-23', true, 'Filter Replacement - 16x20x2', 55, 2],
  ['928941', 5, '2026-10-20', false, 'Commercial Filter Change', 295],
  ['930277', 1, '2026-10-16', true, 'Filter Replacement - 14x25x1', 36],
  ['932508', 2, '2026-10-13', true, 'Filter Replacement - 20x20x2', 58, 3],
  ['934716', 3, '2026-10-09', true, 'HVAC Filter Service', 180],
];

const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const otherInvoices: Invoice[] = ROWS.map(([number, company, date, paid, description, unitPrice, quantity = 1], i) => ({
  id: `inv-${number}`,
  number: `dm_${number}`,
  franchiseId: OTHER_FRANCHISE_ID,
  companyId: `co-other-${company}`,
  invoiceDate: date,
  dueDate: addDays(date, 15),
  paidStatus: paid ? 'paid' : 'unpaid',
  status: 'unprocessed',
  source: 'QuickBooks',
  lineItems: [{ id: `li-other-${i + 1}`, description, quantity, unitPrice, tax: 0 }],
  royaltyPct: 0,
  feePct: 0,
  serviceFeePct: 0,
}));
