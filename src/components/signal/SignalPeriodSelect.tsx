import { useRef, useState } from 'react';
import ButtonBase from '@mui/material/ButtonBase';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import { sg } from './signalTokens';
import { DateRangeField } from '../fas/DateRangeField';
import { formatDate } from '../../utils/payable';
import { periodWindow, todayIso, type DateRange } from '../../utils/period';

type Preset = 'all' | 'day' | 'last7' | 'lastMonth' | 'custom';

const OPTIONS: [Preset, string][] = [
  ['day', 'Today'],
  ['last7', 'Last 7 days'],
  ['lastMonth', 'Last month'],
  ['custom', 'Select date'],
];

function presetRange(p: Exclude<Preset, 'all' | 'custom'>): DateRange {
  const today = todayIso();
  if (p === 'last7') {
    const [y, m, d] = today.split('-').map(Number);
    const from = new Date(y, m - 1, d - 6);
    return { from: `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}-${String(from.getDate()).padStart(2, '0')}`, to: today };
  }
  if (p === 'lastMonth') {
    const [y, m] = today.split('-').map(Number);
    const prev = new Date(y, m - 2, 1);
    return periodWindow('month', `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}-01`);
  }
  return periodWindow(p, today);
}

/** The franchise owner's period: one Signal dropdown of presets, with a calendar for a custom range. */
export function SignalPeriodSelect({ onChange }: { onChange: (range: DateRange | null) => void }) {
  const [preset, setPreset] = useState<Preset>('all');
  const [range, setRange] = useState<DateRange | null>(null);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [calendarAt, setCalendarAt] = useState<HTMLElement | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  const apply = (p: Preset, r: DateRange | null) => {
    setPreset(p);
    setRange(r);
    onChange(r);
  };

  const label =
    preset === 'custom' && range
      ? range.from === range.to
        ? formatDate(range.from)
        : `${formatDate(range.from)} - ${formatDate(range.to)}`
      : (OPTIONS.find(([p]) => p === preset)?.[1] ?? 'All dates');

  return (
    <>
      <ButtonBase
        ref={trigger}
        aria-haspopup="menu"
        aria-expanded={!!menu}
        aria-label={`Period: ${label}`}
        onClick={(e) => setMenu(e.currentTarget)}
        sx={{
          height: 36,
          minWidth: 160,
          pl: 1.5,
          pr: 1,
          gap: 1,
          justifyContent: 'space-between',
          borderRadius: '8px',
          border: `1px solid ${menu || calendarAt ? sg.accent : sg.line}`,
          boxShadow: menu || calendarAt ? `0 0 0 3px ${sg.accentSoft}` : 'none',
          bgcolor: sg.paper,
          fontFamily: 'inherit',
          fontSize: 13,
          color: sg.body,
          whiteSpace: 'nowrap',
          fontVariantNumeric: 'tabular-nums',
          transition: 'border-color 120ms ease, box-shadow 120ms ease',
          '&:hover': { borderColor: menu || calendarAt ? sg.accent : sg.slash },
          '&:focus-visible': { borderColor: sg.accent, boxShadow: `0 0 0 3px ${sg.accentSoft}` },
        }}
      >
        {label}
        <KeyboardArrowDownRounded sx={{ fontSize: 20, color: sg.icon, transform: menu ? 'rotate(180deg)' : 'none', transition: 'transform 120ms ease' }} />
      </ButtonBase>

      <Menu
        anchorEl={menu}
        open={!!menu}
        onClose={() => setMenu(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{ paper: { sx: { mt: 0.5, minWidth: menu?.offsetWidth ?? 160, borderRadius: '8px', border: `1px solid ${sg.line}`, boxShadow: '0 4px 16px rgba(0, 0, 0, 0.06)' } } }}
      >
        {OPTIONS.map(([p, text]) => (
          <MenuItem
            key={p}
            selected={p === preset}
            onClick={() => {
              setMenu(null);
              if (p === 'custom') setCalendarAt(trigger.current);
              else if (p !== 'all') apply(p, presetRange(p));
            }}
            sx={{ fontSize: 13, color: sg.body, minHeight: 36 }}
          >
            {text}
          </MenuItem>
        ))}
      </Menu>

      <DateRangeField
        signal
        value={preset === 'custom' ? range : null}
        openAt={calendarAt}
        onClose={() => setCalendarAt(null)}
        onChange={(r) => apply('custom', r)}
      />
    </>
  );
}
