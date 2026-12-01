import { colors } from '../../theme/tokens';

/**
 * Layout E secondary button, matching the earlier Signal prototypes (Leads: Export / Import / Customize):
 * white, 1px #E6E6E7 border, 8px radius, 36px tall, 14/500 ink text, 18px icons.
 */
export const outlineButtonE = {
  height: 36,
  minWidth: 0,
  px: 1.75,
  borderRadius: '8px',
  border: `1px solid ${colors.line}`,
  bgcolor: colors.paper,
  color: colors.ink,
  fontSize: 14,
  fontWeight: 500,
  textTransform: 'none',
  boxShadow: 'none',
  whiteSpace: 'nowrap',
  '& .MuiButton-startIcon': { mr: 0.75, '& svg': { fontSize: 18 } },
  '& .MuiButton-endIcon': { ml: 0.5, '& svg': { fontSize: 18 } },
  '&:hover': { bgcolor: colors.surface, borderColor: colors.line, boxShadow: 'none' },
  '&:focus-visible': { outline: `2px solid ${colors.green}`, outlineOffset: 2 },
} as const;
