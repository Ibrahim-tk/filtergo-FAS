import { useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import InputAdornment from '@mui/material/InputAdornment';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import CheckRounded from '@mui/icons-material/CheckRounded';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import StorefrontOutlined from '@mui/icons-material/StorefrontOutlined';
import type { Franchise } from '../../types/fas';
import { colors, radius, shadows } from '../../theme/tokens';
import { OTHER_SUBTITLE } from '../../utils/other';
import { franchiseVendor } from '../../utils/qboBill';

/**
 * Layout E: franchise picker in the page header, replacing the franchise column.
 * Outlined 36px trigger ("FA0001 ▾") with a searchable list of franchises and their names.
 */
export function FranchiseMenu({
  franchises,
  value,
  onChange,
}: {
  franchises: Franchise[];
  value: string;
  onChange: (id: string) => void;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [query, setQuery] = useState('');
  const current = franchises.find((f) => f.id === value);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? franchises.filter((f) => `${f.name} ${franchiseVendor(f).name ?? ''} ${f.territory}`.toLowerCase().includes(q)) : franchises;
  }, [franchises, query]);

  const close = () => {
    setAnchor(null);
    setQuery('');
  };

  return (
    <>
      <Button
        variant="outlined"
        color="secondary"
        startIcon={<StorefrontOutlined sx={{ fontSize: '18px !important' }} />}
        endIcon={<KeyboardArrowDownRounded />}
        aria-haspopup="menu"
        aria-expanded={Boolean(anchor)}
        aria-label={`Franchise: ${current?.name ?? 'none'}`}
        onClick={(e) => setAnchor(e.currentTarget)}
        sx={{ fontWeight: 600, color: colors.ink, minWidth: 140, justifyContent: 'space-between' }}
      >
        {current?.name ?? 'Select franchise'}
      </Button>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={close}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        autoFocus={false}
        slotProps={{
          paper: {
            sx: { mt: 0.5, width: 320, borderRadius: `${radius.md}px`, border: `1px solid ${colors.line}`, boxShadow: shadows.menu },
          },
          list: { sx: { py: 0.5, maxHeight: 360 } },
        }}
      >
        <Box sx={{ px: 1, pt: 0.5, pb: 1 }} onKeyDown={(e) => e.stopPropagation()}>
          <TextField
            size="small"
            fullWidth
            autoFocus
            placeholder="Search franchises"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchRounded sx={{ fontSize: 18, color: colors.ink500 }} />
                  </InputAdornment>
                ),
              },
              htmlInput: { 'aria-label': 'Search franchises' },
            }}
          />
        </Box>
        {shown.length === 0 && <Typography sx={{ px: 2, py: 1, fontSize: 13, color: colors.ink600 }}>No franchises match.</Typography>}
        {shown.map((f) => (
          <MenuItem
            key={f.id}
            selected={f.id === value}
            onClick={() => {
              onChange(f.id);
              close();
            }}
            sx={{ mx: 0.5, gap: 1.5, justifyContent: 'space-between' }}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: 14, fontWeight: f.id === value ? 600 : 500, color: colors.ink }} noWrap>
                {f.name}
              </Typography>
              <Typography sx={{ fontSize: 12, color: colors.ink600 }} noWrap title={franchiseVendor(f).name}>
                {f.isOther ? OTHER_SUBTITLE : (franchiseVendor(f).name ?? f.territory)}
              </Typography>
            </Box>
            {f.id === value && <CheckRounded sx={{ fontSize: 16, color: colors.green, flexShrink: 0 }} />}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
