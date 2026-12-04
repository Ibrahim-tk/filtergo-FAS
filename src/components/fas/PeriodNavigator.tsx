import { useState } from 'react';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import { colors } from '../../theme/tokens';
import { periodWindow, todayIso, type DateRange } from '../../utils/period';
import { DateRangeField } from './DateRangeField';

const SEGMENTS = [
  ['all', 'All'],
  ['day', 'Today'],
  ['month', 'This month'],
] as const;

/**
 * Layout E header dates: a date range field (calendar picker) beside an All / Today / This month switch.
 * Today / This month stay selected only while the field shows the current day or month.
 * Emits the range in use, or null for all dates.
 */
export function PeriodNavigator({ onChange }: { onChange: (range: DateRange | null) => void }) {
  const [range, setRangeState] = useState<DateRange | null>(null);
  const setRange = (r: DateRange | null) => {
    setRangeState(r);
    onChange(r);
  };

  const today = todayIso();
  const selected = (unit: 'all' | 'day' | 'month') => {
    if (unit === 'all') return !range;
    const w = periodWindow(unit, today);
    return !!range && range.from === w.from && range.to === w.to;
  };

  const box = { display: 'flex', alignItems: 'center', height: 36, p: '2px', gap: '2px', borderRadius: '8px', border: `1px solid ${colors.line}`, bgcolor: colors.paper };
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
      <DateRangeField value={range} onChange={setRange} />
      <Box role="radiogroup" aria-label="Period" sx={box}>
        {SEGMENTS.map(([unit, text]) => {
          const on = selected(unit);
          return (
            <ButtonBase key={unit} role="radio" aria-checked={on} onClick={() => setRange(unit === 'all' ? null : periodWindow(unit, today))} sx={segment(on)}>
              {text}
            </ButtonBase>
          );
        })}
      </Box>
    </Box>
  );
}
