import type { Bill, Franchise, Invoice } from '../types/fas';
import { invoiceGross, round2 } from './payable';
import { statPeriodRange, todayIso, type StatPeriod } from './period';

/**
 * Finance-officer dashboard selectors. Work queues (to bill, to approve, to pay) are all-time:
 * outstanding work does not expire with the period. Money that moved (collected, paid out) follows the period.
 */

/** A bill still needs the officer's approval: not approved yet and not already paid out. */
export const awaitingApproval = (b: Bill) => !b.approvedOn && !b.paidOn;
/** Paid by the customer but not processed into a bill yet. */
export const readyToBill = (i: Invoice) => i.paidStatus === 'paid' && i.status === 'unprocessed';

const daysBetween = (fromIso: string, toIso: string) =>
  Math.round((new Date(`${toIso}T00:00:00`).getTime() - new Date(`${fromIso}T00:00:00`).getTime()) / 86_400_000);

export type PipelineCell = { amount: number; count: number };
export type Pipeline = {
  collected: PipelineCell;
  readyToBill: PipelineCell;
  awaitingApproval: PipelineCell;
  approvedUnpaid: PipelineCell;
  paidOut: PipelineCell;
  rangeLabel: string;
};

export function pipeline(invoices: Invoice[], bills: Bill[], period: StatPeriod): Pipeline {
  const { contains, label } = statPeriodRange(period);
  const cell = (amount: number, count: number) => ({ amount: round2(amount), count });
  const sum = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((s, x) => s + f(x), 0);

  const collected = invoices.filter((i) => i.paidStatus === 'paid' && contains(i.invoiceDate));
  const toBill = invoices.filter(readyToBill);
  const toApprove = bills.filter(awaitingApproval);
  const approvedUnpaid = bills.filter((b) => b.approvedOn && !b.paidOn);
  const paidOut = bills.filter((b) => contains(b.paidOn));

  return {
    collected: cell(sum(collected, invoiceGross), collected.length),
    readyToBill: cell(sum(toBill, invoiceGross), toBill.length),
    awaitingApproval: cell(sum(toApprove, (b) => b.amount), toApprove.length),
    approvedUnpaid: cell(sum(approvedUnpaid, (b) => b.amount), approvedUnpaid.length),
    paidOut: cell(sum(paidOut, (b) => b.amount), paidOut.length),
    rangeLabel: label,
  };
}

export type ApprovalGroup = {
  franchiseId: string;
  bills: Bill[];
  payable: number;
  oldest: string;
  hasFailed: boolean;
};

/** Bills awaiting approval, one group per franchise, oldest first. */
export function approvalGroups(bills: Bill[]): ApprovalGroup[] {
  const by = new Map<string, Bill[]>();
  for (const b of bills) {
    if (!awaitingApproval(b)) continue;
    by.set(b.franchiseId, [...(by.get(b.franchiseId) ?? []), b]);
  }
  return [...by.entries()]
    .map(([franchiseId, list]) => ({
      franchiseId,
      bills: list,
      payable: round2(list.reduce((s, b) => s + b.amount, 0)),
      oldest: list.reduce((m, b) => (b.billDate < m ? b.billDate : m), list[0].billDate),
      hasFailed: list.some((b) => b.status === 'failed'),
    }))
    .sort((a, b) => a.oldest.localeCompare(b.oldest));
}

/** Payable awaiting approval split by bill age: under 7 days, 7–14 days, over 14 days. */
export function approvalAge(bills: Bill[], today = todayIso()) {
  const out = { fresh: 0, aging: 0, stale: 0 };
  for (const b of bills) {
    if (!awaitingApproval(b)) continue;
    const age = daysBetween(b.billDate, today);
    if (age < 7) out.fresh += b.amount;
    else if (age <= 14) out.aging += b.amount;
    else out.stale += b.amount;
  }
  return { fresh: round2(out.fresh), aging: round2(out.aging), stale: round2(out.stale) };
}

/** Exceptions the officer should clear. */
export function attention(invoices: Invoice[], bills: Bill[], today = todayIso()) {
  return {
    failedSyncs: bills.filter((b) => b.status === 'failed').length,
    overdueCustomer: invoices.filter((i) => i.paidStatus === 'unpaid' && i.dueDate < today).length,
    staleUnbilled: invoices.filter((i) => readyToBill(i) && daysBetween(i.invoiceDate, today) > 14).length,
    staleApproved: bills.filter((b) => b.approvedOn && !b.paidOn && daysBetween(b.approvedOn, today) > 14).length,
  };
}

export type ReadyToBillRow = { franchiseId: string; count: number; gross: number; oldest: string };

/** Paid, unbilled invoices per franchise (largest first), and how many franchises have none. */
export function readyToBillByFranchise(invoices: Invoice[], franchises: Franchise[]) {
  const by = new Map<string, Invoice[]>();
  for (const i of invoices) if (readyToBill(i)) by.set(i.franchiseId, [...(by.get(i.franchiseId) ?? []), i]);
  const rows: ReadyToBillRow[] = [...by.entries()]
    .map(([franchiseId, list]) => ({
      franchiseId,
      count: list.length,
      gross: round2(list.reduce((s, i) => s + invoiceGross(i), 0)),
      oldest: list.reduce((m, i) => (i.invoiceDate < m ? i.invoiceDate : m), list[0].invoiceDate),
    }))
    .sort((a, b) => b.gross - a.gross);
  return { rows, upToDate: franchises.filter((f) => !by.has(f.id)).length };
}

/** Most recent approval date, for the empty state. */
export const lastApproval = (bills: Bill[]) =>
  bills.reduce<string | undefined>((m, b) => (b.approvedOn && (!m || b.approvedOn > m) ? b.approvedOn : m), undefined);

/* ---------- Accountant (payments) dashboard ---------- */

export type PaymentPipeline = {
  awaitingApproval: PipelineCell;
  readyToPay: PipelineCell;
  overdue: PipelineCell;
  paidOut: PipelineCell;
  rangeLabel: string;
};

/**
 * Bills by where the payment stands: awaiting approval, approved and ready to pay (not yet due), approved and
 * overdue (past the due date), and paid out in the period. `dueOf` gives a bill's due date (YYYY-MM-DD).
 */
export function paymentPipeline(bills: Bill[], period: StatPeriod, dueOf: (b: Bill) => string, today = todayIso()): PaymentPipeline {
  const { contains, label } = statPeriodRange(period);
  const cell = (list: Bill[]) => ({ amount: round2(list.reduce((s, b) => s + b.amount, 0)), count: list.length });
  // The same buckets as FAS: awaiting approval, then (approved) ready to pay or overdue.
  const approved = bills.filter((b) => !!b.approvedOn && !b.paidOn);
  return {
    awaitingApproval: cell(bills.filter(awaitingApproval)),
    readyToPay: cell(approved.filter((b) => dueOf(b) >= today)),
    overdue: cell(approved.filter((b) => dueOf(b) < today)),
    paidOut: cell(bills.filter((b) => contains(b.paidOn))),
    rangeLabel: label,
  };
}

/** Payment exceptions to clear. */
export function paymentAttention(bills: Bill[], dueOf: (b: Bill) => string, today = todayIso()) {
  return {
    failedSyncs: bills.filter((b) => b.status === 'failed').length,
    overdue: bills.filter((b) => b.approvedOn && !b.paidOn && dueOf(b) < today).length,
    staleApproved: bills.filter((b) => b.approvedOn && !b.paidOn && daysBetween(b.approvedOn, today) > 14).length,
    staleAwaiting: bills.filter((b) => awaitingApproval(b) && daysBetween(b.billDate, today) > 14).length,
  };
}

/** Unpaid bills per franchise (largest first) with the oldest due date, and how many franchises are paid up. */
export function unpaidByFranchise(bills: Bill[], franchises: Franchise[], dueOf: (b: Bill) => string) {
  const by = new Map<string, Bill[]>();
  for (const b of bills) if (!b.paidOn) by.set(b.franchiseId, [...(by.get(b.franchiseId) ?? []), b]);
  const rows: ReadyToBillRow[] = [...by.entries()]
    .map(([franchiseId, list]) => ({
      franchiseId,
      count: list.length,
      gross: round2(list.reduce((s, b) => s + b.amount, 0)),
      oldest: list.reduce((m, b) => (dueOf(b) < m ? dueOf(b) : m), dueOf(list[0])),
    }))
    .sort((a, b) => b.gross - a.gross);
  return { rows, upToDate: franchises.filter((f) => !by.has(f.id)).length };
}
