import { colors } from '../../theme/tokens';

/**
 * Inline edit fields (Edit bill): a soft grey fill instead of an outline; hover deepens it and reveals the field's
 * own cue (chevron on a dropdown, calendar on a date, pencil on text); focus turns white with a green ring.
 */
export const INLINE_EDIT_SX = {
  '& .MuiOutlinedInput-root': {
    height: 30,
    fontSize: 13,
    borderRadius: '6px',
    color: colors.ink,
    bgcolor: colors.surfaceAlt,
    transition: 'background-color 120ms ease',
    '&:hover': { bgcolor: colors.surface },
    '&.Mui-focused': { bgcolor: colors.paper },
  },
  '& .MuiOutlinedInput-input': { py: 0, px: 1 },
  '& .MuiSelect-select': { py: 0, display: 'flex', alignItems: 'center' },
  // Doubled class (&&) so these beat the theme's outline rules, which have the same weight and can load later.
  '&& .MuiOutlinedInput-notchedOutline': { borderColor: 'transparent' },
  '&& .MuiOutlinedInput-root:hover .MuiOutlinedInput-notchedOutline': { borderColor: 'transparent' },
  '&& .Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: colors.green },
  // Cues stay hidden until hover or focus.
  '& .MuiSelect-icon, & .hover-cue, & input::-webkit-calendar-picker-indicator': { opacity: 0, transition: 'opacity 120ms ease' },
  '& .MuiOutlinedInput-root:hover .MuiSelect-icon, & .MuiOutlinedInput-root:hover .hover-cue, & .MuiOutlinedInput-root:hover input::-webkit-calendar-picker-indicator, & .Mui-focused .MuiSelect-icon, & .Mui-focused input::-webkit-calendar-picker-indicator':
    { opacity: 1 },
  '& .MuiSelect-icon': { color: colors.ink600 },
  // Searchable account pickers (Autocomplete): same height and padding, chevron on hover.
  '& .MuiAutocomplete-inputRoot.MuiOutlinedInput-root': { py: 0, pl: 1, pr: '32px !important' },
  '& .MuiAutocomplete-input.MuiOutlinedInput-input': { p: '0 !important' },
  '& .MuiAutocomplete-popupIndicator': { opacity: 0, color: colors.ink600, transition: 'opacity 120ms ease' },
  '& .MuiOutlinedInput-root:hover .MuiAutocomplete-popupIndicator, & .Mui-focused .MuiAutocomplete-popupIndicator': { opacity: 1 },
  '& .hover-cue': { fontSize: 15, color: colors.ink600, mr: -0.25 },
} as const;

