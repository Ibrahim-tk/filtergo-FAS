import { useState } from 'react';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import InputAdornment from '@mui/material/InputAdornment';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { colors, radius, shadows, type } from '../../theme/tokens';
import { chipToneSx } from '../ui/StatusChip';
import { polish, usePolish } from '../../theme/polish';

/** The one table search field, used by every tab's table: soft-cornered, leading magnifier. */
export function SheetSearch({
  value,
  onChange,
  placeholder,
  width = 360,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  width?: number;
}) {
  // Layout D: toolbar controls are 36px (SoT §6).
  const polished = usePolish();
  return (
    <TextField
      size="small"
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      sx={{
        width,
        '& .MuiOutlinedInput-root': {
          height: polished ? polish.control.md : 40,
          borderRadius: `${radius.md}px`,
          // Same size as the filter buttons beside it.
          fontSize: type.body,
          bgcolor: colors.paper,
          '& fieldset': { borderColor: colors.line },
        },
        '& input::placeholder': { color: colors.ink500, opacity: 1 },
      }}
      slotProps={{
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <SearchRounded sx={{ fontSize: 22, color: colors.ink600 }} />
            </InputAdornment>
          ),
        },
        htmlInput: { 'aria-label': placeholder },
      }}
    />
  );
}

export type FilterOption<T extends string> = { value: T; label: string; /** Left out for a setting rather than a filter (Group by). */ count?: number };

/**
 * Layout C table filter: plain text, a count tag and a chevron; no stroke.
 * The empty value reads as its "All …" label, so the control always names what it shows.
 */
export function PlainFilter<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: T;
  onChange: (v: T) => void;
  /** First option is the "All …" one. */
  options: FilterOption<T>[];
  ariaLabel: string;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const current = options.find((o) => o.value === value) ?? options[0];
  return (
    <>
      <ButtonBase
        aria-haspopup="menu"
        aria-label={`${ariaLabel}: ${current.label}`}
        onClick={(e) => setAnchor(e.currentTarget)}
        sx={{
          height: 40,
          px: 1,
          gap: 1,
          borderRadius: `${radius.md}px`,
          fontFamily: 'inherit',
          fontSize: type.body,
          fontWeight: 500,
          color: colors.ink,
          whiteSpace: 'nowrap',
          '&:hover': { bgcolor: colors.surface },
        }}
      >
        {current.label}
        {current.count !== undefined && (
          <Box
            component="span"
            sx={{ ...chipToneSx('success'), justifyContent: 'center', minWidth: 20 }}
          >
            {current.count}
          </Box>
        )}
        <KeyboardArrowDownRounded
          sx={{ fontSize: 20, color: colors.ink, transition: 'transform 150ms ease', transform: anchor ? 'rotate(180deg)' : 'none' }}
        />
      </ButtonBase>
      <Menu
        anchorEl={anchor}
        open={!!anchor}
        onClose={() => setAnchor(null)}
        slotProps={{
          paper: {
            // Long lists (e.g. customers) scroll inside the menu.
            sx: { mt: 0.5, minWidth: 200, maxHeight: 360, borderRadius: `${radius.md}px`, border: `1px solid ${colors.line}`, boxShadow: shadows.menu },
          },
        }}
      >
        {options.map((o) => (
          <MenuItem
            key={o.value}
            selected={o.value === value}
            onClick={() => {
              onChange(o.value);
              setAnchor(null);
            }}
            // The chosen option reads darker (ink) than the rest; no check mark and no tinted fill.
            sx={{
              fontSize: 13,
              fontWeight: 500,
              display: 'flex',
              gap: 3,
              justifyContent: 'space-between',
              color: colors.chipNeutral,
              '&.Mui-selected, &.Mui-selected:hover, &.Mui-selected.Mui-focusVisible': { bgcolor: 'transparent', color: colors.ink },
              '&.Mui-selected:hover': { bgcolor: colors.rowHover },
            }}
          >
            {o.label}
            {o.count !== undefined && (
              <Box component="span" sx={{ color: colors.ink500, fontVariantNumeric: 'tabular-nums' }}>
                {o.count}
              </Box>
            )}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
