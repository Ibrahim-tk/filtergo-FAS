import Autocomplete, { createFilterOptions } from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import type { SxProps, Theme } from '@mui/material/styles';
import { colors } from '../../theme/tokens';
import type { QboAccount } from '../../utils/qboBill';

/** Search matches the code, the full QuickBooks name or the short name. */
const filter = createFilterOptions<QboAccount>({ stringify: (a) => `${a.code} ${a.name} ${a.short}` });

/**
 * Category/Account picker: MUI Autocomplete over the chart of accounts, so a long list can be searched by
 * typing. `full` shows QuickBooks' full account name (Create bill); `short` the compact "28000 · Sales clearing".
 */
export function AccountSelect({
  value,
  onChange,
  options,
  ariaLabel,
  display = 'short',
  disabled,
  sx,
}: {
  value: string;
  onChange: (code: string) => void;
  options: QboAccount[];
  ariaLabel: string;
  display?: 'short' | 'full';
  disabled?: boolean;
  sx?: SxProps<Theme>;
}) {
  const current = options.find((a) => a.code === value) ?? { code: value, name: value, short: value };
  const label = (a: QboAccount) => (display === 'full' ? `${a.code} ${a.name}` : `${a.code} · ${a.short}`);
  return (
    <Autocomplete
      size="small"
      fullWidth
      disableClearable
      disabled={disabled}
      options={options}
      value={current}
      onChange={(_, a) => a && onChange(a.code)}
      filterOptions={filter}
      getOptionLabel={label}
      isOptionEqualToValue={(a, b) => a.code === b.code}
      renderOption={({ key, ...props }, a) => (
        <Box component="li" key={key} {...props} sx={{ fontSize: 13, display: 'flex', gap: 1 }}>
          <Box component="span" sx={{ fontWeight: 600, color: colors.ink, fontVariantNumeric: 'tabular-nums', minWidth: 52 }}>
            {a.code}
          </Box>
          <Box component="span" sx={{ color: colors.ink700 }}>{a.name}</Box>
        </Box>
      )}
      slotProps={{
        popper: { sx: { minWidth: 360 }, placement: 'bottom-start' },
        listbox: { sx: { maxHeight: 300, py: 0.5 } },
        paper: { sx: { borderRadius: '8px', border: `1px solid ${colors.line}`, boxShadow: '0 8px 24px rgba(16, 24, 40, 0.08)' } },
      }}
      renderInput={(params) => (
        <TextField {...params} placeholder="Search accounts" slotProps={{ htmlInput: { ...params.inputProps, 'aria-label': ariaLabel } }} />
      )}
      sx={sx}
    />
  );
}
