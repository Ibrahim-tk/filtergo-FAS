import { useState } from 'react';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import { colors, transition } from '../../theme/tokens';
import { SegmentPill } from '../ui/SegmentPill';
import { periodWindow, todayIso, type DateRange } from '../../utils/period';
import { DateRangeField } from './DateRangeField';
import { SignalPeriodSelect } from '../signal/SignalPeriodSelect';
import { DateRangeSelect } from './DateRangeSelect';

/** The FAS date control: the dates-and-presets field (true) or the older field with an All / Today / This month switch (false). */
const USE_DATE_RANGE_SELECT = true;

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
export function PeriodNavigator({ onChange, soft = false, initial = null }: { onChange: (range: DateRange | null) => void; /** Signal pages: a soft green pick with green text, like the platform's nav, at 13px. */ soft?: boolean; /** The range to start on (e.g. carried over from the page before). */ initial?: DateRange | null }) {
  const [range, setRangeState] = useState<DateRange | null>(initial);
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

  const box = { position: 'relative', display: 'flex', alignItems: 'center', height: 36, p: '2px', gap: '2px', borderRadius: '8px', border: `1px solid ${colors.line}`, bgcolor: colors.paper };
  const segment = (on: boolean) => ({
    height: 30,
    px: 2,
    borderRadius: '6px',
    fontSize: 13,
    fontWeight: 500,
    fontFamily: 'inherit',
    whiteSpace: 'nowrap',
    // The green fill is the sliding SegmentPill behind the options, so a new pick glides across.
    position: 'relative',
    zIndex: 1,
    color: on ? (soft ? colors.greenText : colors.paper) : colors.ink700,
    bgcolor: 'transparent',
    transition: transition(['background-color', 'color']),
    '&:hover': { color: on ? (soft ? colors.greenText : colors.paper) : colors.ink, bgcolor: on ? 'transparent' : colors.surface },
    '&:focus-visible': { outline: `2px solid ${colors.green}`, outlineOffset: 1 },
  });

  // Signal pages (franchise owner): one dropdown of periods, with a custom range.
  if (soft) return <SignalPeriodSelect onChange={onChange} />;
  if (USE_DATE_RANGE_SELECT) return <DateRangeSelect initial={initial} onChange={onChange} />;

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <DateRangeField value={range} onChange={setRange} signal={soft} />
      <Box role="radiogroup" aria-label="Period" sx={box}>
        <SegmentPill color={soft ? colors.greenTextSoft : colors.green} />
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
