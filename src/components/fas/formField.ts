import { colors } from '../../theme/tokens';

/** Create bill's 44px white field with a 1px border (used inside the grey Billing terms container). */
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
  },
  '& .MuiOutlinedInput-input': { px: 1.5 },
  '& .MuiOutlinedInput-input::placeholder': { color: colors.ink500, opacity: 1 },
} as const;
