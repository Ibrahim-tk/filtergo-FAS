import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import type { PresetLine } from '../../types/fas';
import type { QboAccount } from '../../utils/qboBill';
import { colors } from '../../theme/tokens';
import { FORM_FIELD_SX } from './formField';
import { AccountSelect } from './AccountSelect';

/** The account picker in the same 44px white field as the rates above it. */
const ACCOUNT_SX = {
  ...FORM_FIELD_SX,
  '& .MuiAutocomplete-inputRoot.MuiOutlinedInput-root': { py: 0, pl: 1.5, pr: '36px !important' },
  '& .MuiAutocomplete-input.MuiOutlinedInput-input': { p: '0 !important', cursor: 'pointer', fontVariantNumeric: 'tabular-nums' },
  '& .MuiAutocomplete-popupIndicator': { color: colors.ink500 },
} as const;
/** Light placeholder text for the royalty and territory rows, which start with no description. */
const PLACEHOLDER: Partial<Record<PresetLine['kind'], string>> = { royaltyIncome: 'Royalty/Service Fee', territoryNote: 'Territory Sales' };
const label = { fontSize: 14, fontWeight: 500, lineHeight: '20px', color: colors.ink600 } as const;

/**
 * Default bill items, shown inside the Billing terms card under the rates: each line's Category/Account and
 * description, nothing else (no invoice, no amounts). Used for the global default and for each franchise.
 */
export function LineItemsPreset({
  lines,
  onChange,
  accounts,
  onReset,
  disabled,
}: {
  lines: PresetLine[];
  onChange: (lines: PresetLine[]) => void;
  accounts: QboAccount[];
  /** "Reset to default": a franchise goes back to the global bill items. The global ones have no default above them. */
  onReset?: () => void;
  disabled?: boolean;
}) {
  const update = (id: string, patch: Partial<PresetLine>) => onChange(lines.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  return (
    <Box sx={{ mt: 2.5, pt: 2.25, borderTop: `1px solid ${colors.line}` }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, minHeight: 32 }}>
        <Typography component="h4" sx={{ fontSize: 15, fontWeight: 600, lineHeight: '22px', color: colors.ink }}>
          Bill items
        </Typography>
        {!disabled && onReset && (
          <Button variant="text" onClick={onReset} sx={{ height: 32, px: 1.25, fontSize: 13, fontWeight: 500, textTransform: 'none', color: colors.ink700 }}>
            Reset to default
          </Button>
        )}
      </Box>
      <Box sx={{ mt: 1.25, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, columnGap: 2, rowGap: 1.5 }}>
        <Typography sx={{ ...label, display: { xs: 'none', sm: 'block' }, mb: -0.75 }}>Category/Account</Typography>
        <Typography sx={{ ...label, display: { xs: 'none', sm: 'block' }, mb: -0.75 }}>Description</Typography>
        {lines.map((l) => (
          <Box key={l.id} sx={{ display: 'contents' }}>
            <AccountSelect
              value={l.account}
              onChange={(account) => update(l.id, { account })}
              options={accounts}
              disabled={disabled}
              ariaLabel={`Category/Account for ${l.description || 'this line'}`}
              sx={ACCOUNT_SX}
            />
            <TextField
              fullWidth
              size="small"
              placeholder={PLACEHOLDER[l.kind] ?? 'Description'}
              value={l.description}
              disabled={disabled}
              onChange={(e) => update(l.id, { description: e.target.value })}
              slotProps={{ htmlInput: { 'aria-label': 'Description' } }}
              sx={FORM_FIELD_SX}
            />
          </Box>
        ))}
      </Box>
    </Box>
  );
}
