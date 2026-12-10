import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Typography from '@mui/material/Typography';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import { colors } from '../../theme/tokens';

const text = { fontFamily: 'inherit', fontSize: 13, lineHeight: '20px', color: colors.ink800, fontVariantNumeric: 'tabular-nums' } as const;

const arrowSx = {
  width: 36,
  height: 36,
  border: `1px solid ${colors.line}`,
  borderRadius: '50%',
  color: colors.ink,
  '& svg': { fontSize: 20 },
  '&:hover': { bgcolor: colors.surface },
  '&.Mui-disabled': { color: colors.ink500, borderColor: colors.line },
} as const;

/**
 * Table pager, right-aligned with nothing on the left: "Rows per page: 10 ⌄", "1–10 of 130", then round
 * previous / next buttons.
 */
export function TablePager({
  count,
  page,
  rowsPerPage,
  options,
  onPage,
  onRowsPerPage,
}: {
  count: number;
  /** Zero-based. */
  page: number;
  rowsPerPage: number;
  options: number[];
  onPage: (page: number) => void;
  onRowsPerPage: (n: number) => void;
}) {
  const pageCount = Math.max(1, Math.ceil(count / rowsPerPage));
  const from = count === 0 ? 0 : page * rowsPerPage + 1;
  const to = Math.min(count, (page + 1) * rowsPerPage);
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', columnGap: '24px', rowGap: 1 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <Typography sx={text}>Rows per page:</Typography>
        <Select
          variant="standard"
          disableUnderline
          value={rowsPerPage}
          onChange={(e) => onRowsPerPage(Number(e.target.value))}
          IconComponent={KeyboardArrowDownRounded}
          inputProps={{ 'aria-label': 'Rows per page' }}
          sx={{
            ...text,
            '& .MuiSelect-select': { py: 0, pr: '26px !important', minHeight: 0, bgcolor: 'transparent !important' },
            '& .MuiSelect-icon': { fontSize: 20, color: colors.ink, right: 0 },
          }}
        >
          {options.map((n) => (
            <MenuItem key={n} value={n} sx={{ fontSize: 13 }}>
              {n}
            </MenuItem>
          ))}
        </Select>
      </Box>
      <Typography sx={text}>
        {from.toLocaleString()}–{to.toLocaleString()} of {count.toLocaleString()}
      </Typography>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        <IconButton aria-label="Previous page" disabled={page <= 0} onClick={() => onPage(page - 1)} sx={arrowSx}>
          <ChevronLeftRounded />
        </IconButton>
        <IconButton aria-label="Next page" disabled={page >= pageCount - 1} onClick={() => onPage(page + 1)} sx={arrowSx}>
          <ChevronRightRounded />
        </IconButton>
      </Box>
    </Box>
  );
}
