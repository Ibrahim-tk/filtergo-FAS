import type { StatusTone } from '../components/ui/StatusChip';
import type { Bill, Company, Franchise, Invoice } from '../types/fas';
import { franchiseVendor, termsDays } from './qboBill';
import { billInvoiceIds } from './bills';
import { approvalOf } from '../components/fas/sheetFormat';

export type Health = 'Healthy' | 'In progress' | 'At risk' | 'No activity';

export const HEALTH_TONE: Record<Health, StatusTone> = {
  Healthy: 'success',
  'In progress': 'info',
  'At risk': 'error',
  'No activity': 'neutral',
};

export type ReportRow = {
  id: string;
  franchise: string;
  territory: string;
  vendor: string;
  state: string;
  companies: number;
  bills: number;
  billed: number;
  royalty: number;
  paid: number;
  outstanding: number;
  /** Bills paid out to the franchise. */
  paidCount: number;
  health: Health;
  /** Activity overview (Reports). */
  invoices: number;
  /** Paid invoices with no bill yet: the billing backlog. */
  unbilled: number;
  /** Bills waiting on Home Office approval. */
  pendingApproval: number;
  royaltyPct?: number;
  /** Days until a bill is due (Net N). */
  termsDays: number;
  /** Latest bill date (YYYY-MM-DD), if any. */
  lastBillDate?: string;
};

/** Paid invoices in the period that no bill covers yet, per invoice id lookup over every bill. */
function billedIds(allBills: Bill[]): Set<string> {
  const ids = new Set<string>();
  for (const b of allBills) for (const id of billInvoiceIds(b)) ids.add(id);
  return ids;
}

function stateOf(territory: string) {
  const i = territory.lastIndexOf(',');
  return i === -1 ? 'Other' : territory.slice(i + 1).trim();
}

/** One franchise's report figures from the bills in the period. */
export function reportRow(
  fr: Franchise,
  periodBills: Bill[],
  companies: Company[],
  activity?: { periodInvoices: Invoice[]; allBills: Bill[] },
): ReportRow {
  const frBills = periodBills.filter((b) => b.franchiseId === fr.id);
  const frInvoices = activity ? activity.periodInvoices.filter((i) => i.franchiseId === fr.id) : [];
  const billed = activity ? billedIds(activity.allBills.filter((b) => b.franchiseId === fr.id)) : new Set<string>();
  const rates = [...new Set(frInvoices.map((i) => i.royaltyPct ?? 0))];
  const synced = frBills.filter((b) => b.status === 'synced');
  const pending = frBills.filter((b) => b.status === 'pending').length;
  const failed = frBills.filter((b) => b.status === 'failed').length;
  const health: Health = failed > 0 ? 'At risk' : pending > 0 ? 'In progress' : synced.length > 0 ? 'Healthy' : 'No activity';
  return {
    id: fr.id,
    franchise: fr.name,
    territory: fr.territory,
    vendor: franchiseVendor(fr).name || franchiseVendor(fr).code,
    state: stateOf(fr.territory),
    companies: companies.filter((c) => c.franchiseId === fr.id).length,
    bills: frBills.length,
    billed: frBills.reduce((t, b) => t + b.gross, 0),
    royalty: frBills.reduce((t, b) => t + b.royalty, 0),
    // Paid and outstanding follow payment to the franchise (paidOn), as on the FAS page.
    paid: frBills.filter((b) => b.paidOn).reduce((t, b) => t + b.amount, 0),
    outstanding: frBills.filter((b) => !b.paidOn).reduce((t, b) => t + b.amount, 0),
    paidCount: frBills.filter((b) => b.paidOn).length,
    health,
    invoices: frInvoices.length,
    unbilled: frInvoices.filter((i) => i.paidStatus === 'paid' && !billed.has(i.id)).length,
    pendingApproval: frBills.filter((b) => approvalOf(b) === 'pending').length,
    royaltyPct: fr.royaltyPct ?? (rates.length === 1 ? rates[0] : undefined),
    termsDays: termsDays(fr),
    lastBillDate: frBills.reduce<string | undefined>((m, b) => (!m || b.billDate > m ? b.billDate : m), undefined),
  };
}
