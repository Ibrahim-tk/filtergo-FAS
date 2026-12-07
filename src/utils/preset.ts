import type { Franchise, PresetLine } from '../types/fas';
import { accountOptions } from './qboBill';

let presetSeq = 0;
export const presetId = () => `pl-${Date.now().toString(36)}-${(presetSeq += 1)}`;

/**
 * The four default bill items for each invoice: the payment to the franchise and the royalty and territory collected
 * (both pre-filled), then royalty income and territory note, whose accounts are left to be chosen.
 */
export function standardPreset(f?: Pick<Franchise, 'id' | 'name'>): PresetLine[] {
  const [clearing] = accountOptions(f);
  return [
    { id: presetId(), kind: 'payment', description: 'Payment to franchise', account: clearing.code },
    { id: presetId(), kind: 'retained', description: 'Royalty & territory collected', account: clearing.code },
    // Royalty and territory: their rows are set, but nothing is allocated yet (no account, and the description is only a
    // placeholder); both are filled in Settings.
    { id: presetId(), kind: 'royaltyIncome', description: '', account: '' },
    { id: presetId(), kind: 'territoryNote', description: '', account: '' },
  ];
}

/** A copy of a preset with fresh line IDs, so a franchise's edits never touch the global lines. */
export const copyPreset = (lines: PresetLine[]): PresetLine[] => lines.map((l) => ({ ...l, id: presetId() }));
