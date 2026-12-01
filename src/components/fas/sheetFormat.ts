import type { StatusTone } from '../ui/StatusChip';
import { formatDateShort } from '../../utils/payable';

/** "2026-06-25" → "06/27/26": the Saturday that closes the week. */
export function weekEnding(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + (6 - date.getDay()));
  return formatDateShort(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`);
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
  unpaid: { label: 'Unpaid', tone: 'warning' },
  none: { label: 'None', tone: 'neutral' },
};

export type Approval = 'pending' | 'approved' | 'skipped';
/** Layout E approval: Pending / Approved; a bill paid out before approval reads Skipped. */
export const APPROVAL_META_E: Record<Approval, { label: string; tone: StatusTone }> = {
  pending: { label: 'Pending', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
  skipped: { label: 'Skipped', tone: 'neutral' },
};

export function approvalOf(b: { approvedOn?: string; paidOn?: string }): Approval {
  return b.approvedOn ? 'approved' : b.paidOn ? 'skipped' : 'pending';
}

