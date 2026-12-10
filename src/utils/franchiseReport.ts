import type { StatusTone } from '../components/ui/StatusChip';
import type { Bill, Company, Franchise } from '../types/fas';
import { franchiseVendor } from './qboBill';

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
};

function stateOf(territory: string) {
  const i = territory.lastIndexOf(',');
  return i === -1 ? 'Other' : territory.slice(i + 1).trim();
}

/** One franchise's report figures from the bills in the period. */
export function reportRow(fr: Franchise, periodBills: Bill[], companies: Company[]): ReportRow {
  const frBills = periodBills.filter((b) => b.franchiseId === fr.id);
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
  };
}
