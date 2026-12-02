import { useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Popover from '@mui/material/Popover';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import { colors } from '../../theme/tokens';
import { periodWindow, shiftWindow, todayIso, windowLabel, type DateRange } from '../../utils/period';

/** What the arrows step by: a day, a calendar month, or the length of a range picked by hand. */
type Mode = { unit: 'all' } | { unit: 'day' | 'month' | 'custom'; range: DateRange };

const SEGMENTS = [
  ['all', 'All'],
  ['day', 'Today'],
  ['month', 'This month'],
] as const;

/**
 * Layout E header dates: a "‹ Dec 2, 2026 ›" stepper beside an All / Today / This month switch.
 * The arrows step one day or one month back or forward; Today / This month stay selected only while
 * they show the current day or month. Clicking the date opens a custom From / To range.
 * Emits the range in use, or null for all dates.
 */
export function PeriodNavigator({ onChange }: { onChange: (range: DateRange | null) => void }) {
  const [mode, setModeState] = useState<Mode>({ unit: 'all' });
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [draft, setDraft] = useState<DateRange>({ from: todayIso(), to: todayIso() });

  const setMode = (m: Mode) => {
    setModeState(m);
    onChange(m.unit === 'all' ? null : m.range);
  };
  const pick = (unit: 'all' | 'day' | 'month') =>
    setMode(unit === 'all' ? { unit } : { unit, range: periodWindow(unit, todayIso()) });
  const step = (dir: -1 | 1) => {
    if (mode.unit !== 'all') setMode({ unit: mode.unit, range: shiftWindow(mode.unit, mode.range, dir) });
  };

  const today = todayIso();
  const isCurrent = (unit: 'day' | 'month') =>
    mode.unit === unit && mode.range.from === periodWindow(unit, today).from;
  const selected = (unit: 'all' | 'day' | 'month') => (unit === 'all' ? mode.unit === 'all' : isCurrent(unit));
  const label = mode.unit === 'all' ? 'All dates' : windowLabel(mode.unit, mode.range);
  const stepNoun = mode.unit === 'month' ? 'month' : mode.unit === 'day' ? 'day' : 'range';
  const valid = !!draft.from && !!draft.to && draft.from <= draft.to;

  const box = { display: 'flex', alignItems: 'center', height: 36, p: '2px', gap: '2px', borderRadius: '8px', border: `1px solid ${colors.line}`, bgcolor: colors.paper };
  const arrow = {
    width: 30,
    height: 30,
    borderRadius: '6px',
    color: colors.ink700,
    '&:hover': { bgcolor: colors.surface, color: colors.ink },
    '&.Mui-disabled': { color: colors.ink500, opacity: 0.5 },
    '&:focus-visible': { outline: `2px solid ${colors.green}`, outlineOffset: 1 },
  };
  const segment = (on: boolean) => ({
    height: 30,
    px: 2,
    borderRadius: '6px',
    fontSize: 14,
    fontWeight: 500,
    fontFamily: 'inherit',
    whiteSpace: 'nowrap',
    color: on ? colors.paper : colors.ink700,
    bgcolor: on ? colors.green : 'transparent',
    transition: 'background-color 120ms ease, color 120ms ease',
    '&:hover': { color: on ? colors.paper : colors.ink, bgcolor: on ? colors.green : colors.surface },
    '&:focus-visible': { outline: `2px solid ${colors.green}`, outlineOffset: 1 },
  });

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <Box sx={box}>
        <Tooltip title={mode.unit === 'all' ? '' : `Previous ${stepNoun}`}>
          <span>
            <ButtonBase aria-label={`Previous ${stepNoun}`} disabled={mode.unit === 'all'} onClick={() => step(-1)} sx={arrow}>
              <ChevronLeftRounded sx={{ fontSize: 20 }} />
            </ButtonBase>
          </span>
        </Tooltip>
        <Tooltip title="Pick a date range">
          <ButtonBase
            aria-haspopup="dialog"
            onClick={(e) => {
              setDraft(mode.unit === 'all' ? { from: today, to: today } : mode.range);
              setAnchor(e.currentTarget);
            }}
            sx={{
              height: 30,
              px: 1,
              minWidth: 150,
              borderRadius: '6px',
              fontFamily: 'inherit',
              fontSize: 14,
              fontWeight: 500,
              color: colors.ink,
              whiteSpace: 'nowrap',
              fontVariantNumeric: 'tabular-nums',
              '&:hover': { bgcolor: colors.surface },
              '&:focus-visible': { outline: `2px solid ${colors.green}`, outlineOffset: 1 },
            }}
          >
            {label}
          </ButtonBase>
        </Tooltip>
        <Tooltip title={mode.unit === 'all' ? '' : `Next ${stepNoun}`}>
          <span>
            <ButtonBase aria-label={`Next ${stepNoun}`} disabled={mode.unit === 'all'} onClick={() => step(1)} sx={arrow}>
              <ChevronRightRounded sx={{ fontSize: 20 }} />
            </ButtonBase>
          </span>
        </Tooltip>
      </Box>

      <Box role="radiogroup" aria-label="Period" sx={box}>
        {SEGMENTS.map(([unit, text]) => {
          const on = selected(unit);
          return (
            <ButtonBase key={unit} role="radio" aria-checked={on} onClick={() => pick(unit)} sx={segment(on)}>
              {text}
            </ButtonBase>
          );
        })}
      </Box>

      <Popover
        open={!!anchor}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{ paper: { sx: { mt: 1, p: 2, width: 320, borderRadius: '8px', border: `1px solid ${colors.line}`, boxShadow: '0 8px 24px rgba(16, 24, 40, 0.08)' } } }}
      >
        <Typography sx={{ fontSize: 14, fontWeight: 600, color: colors.ink, mb: 1.5 }}>Date range</Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
          {(['from', 'to'] as const).map((k) => (
            <TextField
              key={k}
              type="date"
              size="small"
              label={k === 'from' ? 'From' : 'To'}
              value={draft[k]}
              onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px', fontSize: 13 } }}
            />
          ))}
        </Box>
        {draft.from && draft.to && draft.from > draft.to && (
          <Typography sx={{ fontSize: 12, color: colors.red, mt: 1 }}>The start date is after the end date.</Typography>
        )}
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 2 }}>
          <Button variant="outlined" color="secondary" onClick={() => setAnchor(null)}>
            Cancel
          </Button>
          <Button
            variant="contained"
            disabled={!valid}
            onClick={() => {
              setMode({ unit: 'custom', range: draft });
              setAnchor(null);
            }}
          >
            Apply
          </Button>
        </Box>
      </Popover>
    </Box>
  );
}
