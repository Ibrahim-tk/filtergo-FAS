import type { Franchise, PresetLine } from '../types/fas';
import { accountOptions } from './qboBill';

let presetSeq = 0;
export const presetId = () => `pl-${Date.now().toString(36)}-${(presetSeq += 1)}`;

/** Every line a bill can carry for one invoice; Territory note stays in the set at 0% so it's ready when a rate is set. */
export function standardPreset(f?: Pick<Franchise, 'id' | 'name'>): PresetLine[] {
  const [clearing, royalties, note] = accountOptions(f);
  return [
    { id: presetId(), kind: 'payment', description: 'Payment to franchise', account: clearing.code },
    { id: presetId(), kind: 'retained', description: 'Royalty & territory collected', account: clearing.code },
    { id: presetId(), kind: 'royaltyIncome', description: 'Royalty income', account: royalties.code },
    { id: presetId(), kind: 'territoryNote', description: 'Territory note', account: note.code },
  ];
}

/** A copy of a preset with fresh line IDs, so a franchise's edits never touch the brand-wide lines. */
export const copyPreset = (lines: PresetLine[]): PresetLine[] => lines.map((l) => ({ ...l, id: presetId() }));
