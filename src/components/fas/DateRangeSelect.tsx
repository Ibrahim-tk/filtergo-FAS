import { useState } from 'react';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import { colors, transition } from '../../theme/tokens';
import { centralNow, type DateRange } from '../../utils/period';
import { DateRangeField } from './DateRangeField';

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** "12/04/2026": the full year, as the field reads. */
const long = (s: string) => {
  const [y, m, d] = s.split('-');
  return `${m}/${d}/${y}`;
};

type Preset = 'today' | 'last7' | 'last30' | 'last6m';
const PRESETS: [Preset, string][] = [
  ['today', 'Today'],
  ['last7', 'Last 7 Days'],
  ['last30', 'Last 30 Days'],
  ['last6m', 'Last 6 Months'],
];

/** The range a preset covers, ending today. */
function presetRange(p: Preset, now = centralNow()): DateRange {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  const day = (offset: number) => iso(new Date(y, m, d + offset));
  switch (p) {
    case 'today':
      return { from: day(0), to: day(0) };
    case 'last7':
      return { from: day(-6), to: day(0) };
    case 'last30':
      return { from: day(-29), to: day(0) };
    case 'last6m':
      return { from: iso(new Date(y, m - 6, d + 1)), to: day(0) };
  }
}

/** The preset a range matches, or null for a custom range. */
function presetOf(range: DateRange | null): Preset | null {
  for (const [p] of PRESETS) {
    const r = presetRange(p);
    if (range && r.from === range.from && r.to === range.to) return p;
  }
  return null;
}

/**
 * One field for dates: a calendar button showing the range ("12/04/2026 - 12/10/2026", which opens the calendar)
 * and, after a divider, a preset dropdown (Today, Last 7 Days, Last 30 Days, Last 6 Months). With no dates picked it
 * reads "Select dates" and covers all dates. Emits the range in use, or null for all dates.
 */
export function DateRangeSelect({ onChange, initial = null }: { onChange: (range: DateRange | null) => void; initial?: DateRange | null }) {
  const [range, setRangeState] = useState<DateRange | null>(initial);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [calendarAt, setCalendarAt] = useState<HTMLElement | null>(null);
  const [field, setField] = useState<HTMLElement | null>(null);
  const setRange = (r: DateRange | null) => {
    setRangeState(r);
    onChange(r);
  };

  const preset = presetOf(range);
  const label = !range ? 'Select dates' : range.from === range.to ? long(range.from) : `${long(range.from)} - ${long(range.to)}`;
  const part = {
    height: '100%',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 1,
    px: 1.5,
    fontFamily: 'inherit',
    fontSize: 13,
    fontWeight: 500,
    color: colors.ink,
    whiteSpace: 'nowrap',
    transition: transition(['background-color']),
    '&:hover': { bgcolor: colors.surface },
    '&:focus-visible': { outline: `2px solid ${colors.green}`, outlineOffset: -2 },
  };

  return (
    <>
      <Box
        ref={setField}
        sx={{ display: 'inline-flex', alignItems: 'stretch', height: 36, borderRadius: '8px', border: `1px solid ${colors.line}`, bgcolor: colors.paper, overflow: 'hidden', flexShrink: 0 }}
      >
        <ButtonBase aria-label={`Pick dates, ${label}`} onClick={() => setCalendarAt(field)} sx={part}>
          <CalendarTodayOutlined sx={{ fontSize: 16, color: colors.ink700 }} />
          {/* With all dates the preset says so; the dates side then just invites a pick. */}
          <Box component="span" sx={{ color: range ? colors.ink : colors.ink600, fontWeight: range ? 500 : 400 }}>
            {label}
          </Box>
        </ButtonBase>
        <Box sx={{ width: '1px', my: 1, bgcolor: colors.line }} />
        <ButtonBase aria-label="Date presets" aria-haspopup="menu" aria-expanded={!!menu} onClick={(e) => setMenu(e.currentTarget)} sx={part}>
          {preset ? PRESETS.find(([p]) => p === preset)![1] : range ? 'Custom' : 'All dates'}
          <KeyboardArrowDownRounded sx={{ fontSize: 18, color: colors.ink700 }} />
        </ButtonBase>
      </Box>
      <Menu
        anchorEl={menu}
        open={!!menu}
        onClose={() => setMenu(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { mt: 0.5, minWidth: 180 } } }}
      >
        {PRESETS.map(([p, text]) => (
          <MenuItem
            key={p}
            selected={preset === p}
            onClick={() => {
              setRange(presetRange(p));
              setMenu(null);
            }}
          >
            <ListItemText>{text}</ListItemText>
          </MenuItem>
        ))}
      </Menu>
      {/* The calendar, opened from the dates. */}
      <DateRangeField value={range} onChange={setRange} openAt={calendarAt} onClose={() => setCalendarAt(null)} />
    </>
  );
}
