import { colors } from '../../theme/tokens';

/** Fill of a disabled field: a solid muted grey, a step darker than the grey Billing terms container. */
const DISABLED_FILL = '#EBEBED';

/**
 * Create bill's 44px white field with a 1px border (used inside the grey Billing terms container). Disabled (view-only
 * access), it becomes a filled muted grey with no outline and readable grey text, rather than a faint outlined box.
 */
export const FORM_FIELD_SX = {
  '& .MuiOutlinedInput-root': {
    height: 44,
    borderRadius: '8px',
    fontSize: 14,
    color: colors.ink,
    bgcolor: colors.paper,
    '& fieldset': { borderColor: colors.line },
    '&:hover fieldset': { borderColor: colors.ink400 },
    '&.Mui-focused fieldset': { borderColor: colors.green, borderWidth: 1 },
    '&.Mui-disabled': {
      bgcolor: DISABLED_FILL,
      color: colors.ink700,
      '& fieldset': { borderColor: 'transparent' },
      '& .MuiInputBase-input': { WebkitTextFillColor: colors.ink700, cursor: 'not-allowed' },
      // Empty fields keep their lighter placeholder, so they don't read as values.
      '& .MuiInputBase-input::placeholder': { WebkitTextFillColor: colors.ink500 },
      '& .MuiSelect-icon, & .MuiAutocomplete-popupIndicator': { color: colors.ink500 },
    },
  },
  '& .MuiOutlinedInput-input': { px: 1.5 },
  '& .MuiOutlinedInput-input::placeholder': { color: colors.ink500, opacity: 1 },
} as const;

/** The same field, read-only: white like the rest, with greyed-out text and no hover or focus colour, so it reads as worked out, not typed. */
export const READONLY_FIELD_SX = {
  ...FORM_FIELD_SX,
  '& .MuiOutlinedInput-root': {
    ...FORM_FIELD_SX['& .MuiOutlinedInput-root'],
    bgcolor: colors.paper,
    color: colors.ink500,
    '&:hover fieldset': { borderColor: colors.line },
    '&.Mui-focused fieldset': { borderColor: colors.line, borderWidth: 1 },
  },
  '& .MuiOutlinedInput-input': { px: 1.5, cursor: 'default' },
} as const;

/** The franchise's share of each invoice: what royalty and territory leave of 100%. */
export const franchiseShare = (royaltyPct: number, territoryPct: number) => Math.round((100 - royaltyPct - territoryPct) * 100) / 100;
