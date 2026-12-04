import type { StatusTone } from '../ui/StatusChip';
import { formatDate } from '../../utils/payable';

/** "2026-06-25" → "06/27/2026": the Saturday that closes the week. */
export function weekEnding(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + (6 - date.getDay()));
  return formatDate(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`);
}

/** "2026-06-25" → "Jun 2026" (the sheet's YY.MM, written out). */
export function periodLabel(iso: string): string {
  const [y, m] = iso.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

/** "Royalty 15%" when every row shares the rate, else just "Royalty". */
export function rateLabel(name: string, pcts: number[]): string {
  const uniq = [...new Set(pcts)];
  return uniq.length === 1 ? `${name} ${uniq[0]}%` : name;
}

/** Layout E: "Royalty (15%)", the rate in brackets; just the name when rows differ. */
/** Layout E column header: the name, with the rate as a tag beside it ("Royalty [25%]") when every row shares it. */
export function rateColE(name: string, pcts: number[]): { label: string; tag?: string } {
  const uniq = [...new Set(pcts)];
  return uniq.length === 1 ? { label: name, tag: `${uniq[0]}%` } : { label: name };
}

export function rateLabelE(name: string, pcts: number[]): string {
  const uniq = [...new Set(pcts)];
  return uniq.length === 1 ? `${name} (${uniq[0]}%)` : name;
}

export type Payout = 'paid' | 'partial' | 'unpaid' | 'none';
export const PAYOUT_META: Record<Payout, { label: string; tone: StatusTone }> = {
  paid: { label: 'Franchise paid', tone: 'success' },
  partial: { label: 'Partly paid', tone: 'info' },
  unpaid: { label: 'Franchise unpaid', tone: 'warning' },
  none: { label: 'Not billed', tone: 'neutral' },
};

/** Layout E: one-word statuses; the column header says what they are about. */
export const PAYOUT_META_E: Record<Payout, { label: string; tone: StatusTone }> = {
  paid: { label: 'Paid', tone: 'success' },
  partial: { label: 'Partial', tone: 'info' },
  // Yellow (not amber), so an unpaid bill reads apart from a Pending approval beside it.
  unpaid: { label: 'Unpaid', tone: 'yellow' },
  none: { label: 'None', tone: 'neutral' },
};

export type Approval = 'pending' | 'approved';
/** Layout E approval: Pending or Approved only. */
export const APPROVAL_META_E: Record<Approval, { label: string; tone: StatusTone }> = {
  pending: { label: 'Pending', tone: 'warning' },
  // Blue, so it doesn't match the green Paid bill status beside it.
  approved: { label: 'Approved', tone: 'info' },
};

/** A bill already paid to the franchise counts as approved (older records have a pay date but no approval date). */
export function approvalOf(b: { approvedOn?: string; paidOn?: string }): Approval {
  return b.approvedOn || b.paidOn ? 'approved' : 'pending';
}


/** A bill's payment status (Scott's payments view): paid, overdue, approved and due, or still awaiting approval. */
export type PaymentStatus = 'paid' | 'overdue' | 'ready' | 'awaiting';

export const PAYMENT_META: Record<PaymentStatus, { label: string; tone: StatusTone }> = {
  paid: { label: 'Paid', tone: 'success' },
  overdue: { label: 'Overdue', tone: 'error' },
  ready: { label: 'Ready to pay', tone: 'info' },
  awaiting: { label: 'Awaiting approval', tone: 'warning' },
};

/**
 * `due` and `today` are YYYY-MM-DD. Every unpaid bill is in exactly one bucket: awaiting approval (it can't be
 * paid yet), or, once approved, ready to pay until its due date and overdue after it.
 */
export function paymentStatusOf(b: { approvedOn?: string; paidOn?: string }, due: string, today: string): PaymentStatus {
  if (b.paidOn) return 'paid';
  if (approvalOf(b) !== 'approved') return 'awaiting';
  return due < today ? 'overdue' : 'ready';
}

/** Whole days from `from` to `to` (YYYY-MM-DD). */
export const daysBetween = (from: string, to: string) => Math.round((new Date(`${to}T00:00:00`).getTime() - new Date(`${from}T00:00:00`).getTime()) / 86400000);
