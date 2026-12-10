import { useState, type MouseEvent } from 'react';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import IconButton from '@mui/material/IconButton';
import Popover from '@mui/material/Popover';
import Typography from '@mui/material/Typography';
import ArrowDropDownRounded from '@mui/icons-material/ArrowDropDownRounded';
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import { colors } from '../../theme/tokens';
import { formatDate } from '../../utils/payable';
import { centralNow, todayIso, type DateRange } from '../../utils/period';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const CELL = 44;
const pad = (n: number) => String(n).padStart(2, '0');
const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const ordered = (a: string, b: string): DateRange => (a <= b ? { from: a, to: b } : { from: b, to: a });

/** The month's weeks, Sunday first, padded with the days of the months either side. */
function monthCells(year: number, month: number) {
  const first = new Date(year, month, 1);
  const lead = first.getDay();
  const count = Math.ceil((lead + new Date(year, month + 1, 0).getDate()) / 7) * 7;
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(year, month, 1 - lead + i);
    return { iso: toIso(d), day: d.getDate(), inMonth: d.getMonth() === month, dow: d.getDay() };
  });
}

/**
 * A date range field: "11/29/2026 - 12/03/2026" with a calendar icon. It opens a month calendar where the
 * first click sets the start, the second sets the end (in either order) and applies the range.
 */
export function DateRangeField({
  value,
  onChange,
  placeholder = 'All dates',
}: {
  value: DateRange | null;
  onChange: (range: DateRange) => void;
  placeholder?: string;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [view, setView] = useState(() => ({ year: centralNow().getFullYear(), month: centralNow().getMonth() }));
  const [pickMonth, setPickMonth] = useState(false);
  /** The first click of a new range, while the second is awaited. */
  const [start, setStart] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);

  const today = todayIso();
  const label = value ? (value.from === value.to ? formatDate(value.from) : `${formatDate(value.from)} - ${formatDate(value.to)}`) : placeholder;
  // While a range is being picked, the hovered day previews its end.
  const shown = start ? ordered(start, hover ?? start) : value;

  const open = (e: MouseEvent<HTMLElement>) => {
    const base = new Date(`${value?.to ?? today}T00:00:00`);
    setView({ year: base.getFullYear(), month: base.getMonth() });
    setPickMonth(false);
    setStart(null);
    setHover(null);
    setAnchor(e.currentTarget);
  };
  const close = () => setAnchor(null);
  const step = (dir: -1 | 1) =>
    setView(({ year, month }) => (pickMonth ? { year: year + dir, month } : { year: month + dir < 0 ? year - 1 : month + dir > 11 ? year + 1 : year, month: (month + dir + 12) % 12 }));
  const pickDay = (iso: string) => {
    if (!start) {
      setStart(iso);
      return;
    }
    onChange(ordered(start, iso));
    setStart(null);
    close();
  };

  const nav = {
    width: 32,
    height: 32,
    color: colors.ink700,
    '&:hover': { bgcolor: colors.surface, color: colors.ink },
  };

  return (
    <>
      <ButtonBase
        aria-haspopup="dialog"
        aria-expanded={!!anchor}
        aria-label={value ? `Date range ${label}` : 'Pick a date range'}
        onClick={open}
        sx={{
          // Fixed width: room for the longest label ("12/03/26 - 12/24/26") plus a little spare, so the header never
          // shifts when the dates change.
          height: 36,
          width: 216,
          flexShrink: 0,
          pl: 1.5,
          pr: 0.5,
          gap: 1.5,
          justifyContent: 'space-between',
          borderRadius: '8px',
          border: `1px solid ${anchor ? colors.green : colors.line}`,
          boxShadow: anchor ? `0 0 0 3px ${colors.greenSoft}` : 'none',
          bgcolor: colors.paper,
          fontFamily: 'inherit',
          fontSize: 13,
          fontWeight: 500,
          color: value ? colors.ink : colors.ink700,
          whiteSpace: 'nowrap',
          fontVariantNumeric: 'tabular-nums',
          transition: 'border-color 120ms ease, box-shadow 120ms ease',
          '&:hover': { borderColor: anchor ? colors.green : colors.ink500 },
          '&:focus-visible': { borderColor: colors.green, boxShadow: `0 0 0 3px ${colors.greenSoft}` },
        }}
      >
        {label}
        <Box component="span" sx={{ display: 'grid', placeItems: 'center', width: 28, height: 28, borderRadius: '6px', bgcolor: colors.surface, color: colors.ink700 }}>
          <CalendarTodayOutlined sx={{ fontSize: 16 }} />
        </Box>
      </ButtonBase>

      <Popover
        open={!!anchor}
        anchorEl={anchor}
        onClose={close}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { role: 'dialog', 'aria-label': 'Choose a date range', sx: { mt: 1, p: 2.5, borderRadius: '12px', border: `1px solid ${colors.line}`, boxShadow: '0 8px 24px rgba(16, 24, 40, 0.08)' } } }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2, width: CELL * 7 }}>
          <ButtonBase
            aria-label={pickMonth ? 'Back to days' : 'Choose a month'}
            onClick={() => setPickMonth((m) => !m)}
            sx={{ height: 32, pl: 1, pr: 0.25, borderRadius: '6px', fontFamily: 'inherit', fontSize: 16, fontWeight: 500, color: colors.ink, '&:hover': { bgcolor: colors.surface } }}
          >
            {pickMonth ? view.year : `${MONTHS[view.month]} ${view.year}`}
            <ArrowDropDownRounded sx={{ ml: 0.5, color: colors.ink600, transform: pickMonth ? 'rotate(180deg)' : 'none', transition: 'transform 120ms ease' }} />
          </ButtonBase>
          <Box sx={{ display: 'flex', gap: 0.5 }}>
            <IconButton aria-label={pickMonth ? 'Previous year' : 'Previous month'} onClick={() => step(-1)} sx={nav}>
              <ChevronLeftRounded sx={{ fontSize: 22 }} />
            </IconButton>
            <IconButton aria-label={pickMonth ? 'Next year' : 'Next month'} onClick={() => step(1)} sx={nav}>
              <ChevronRightRounded sx={{ fontSize: 22 }} />
            </IconButton>
          </Box>
        </Box>

        {pickMonth ? (
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', rowGap: 1, columnGap: 1, width: CELL * 7 }}>
            {MONTHS.map((m, i) => {
              const on = i === view.month;
              return (
                <ButtonBase
                  key={m}
                  onClick={() => {
                    setView((v) => ({ ...v, month: i }));
                    setPickMonth(false);
                  }}
                  sx={{
                    height: 40,
                    borderRadius: '20px',
                    fontFamily: 'inherit',
                    fontSize: 14,
                    color: on ? colors.paper : colors.ink800,
                    bgcolor: on ? colors.green : 'transparent',
                    '&:hover': { bgcolor: on ? colors.green : colors.surface },
                  }}
                >
                  {m.slice(0, 3)}
                </ButtonBase>
              );
            })}
          </Box>
        ) : (
          <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(7, ${CELL}px)`, rowGap: 1 }} onMouseLeave={() => setHover(null)}>
            {WEEKDAYS.map((d, i) => (
              <Typography key={i} aria-hidden sx={{ height: 32, display: 'grid', placeItems: 'center', fontSize: 13, color: colors.ink600 }}>
                {d}
              </Typography>
            ))}
            {monthCells(view.year, view.month).map((c) => {
              const inRange = !!shown && c.iso >= shown.from && c.iso <= shown.to;
              const isStart = !!shown && c.iso === shown.from;
              const isEnd = !!shown && c.iso === shown.to;
              const edge = isStart || isEnd;
              // The band rounds off at the range's ends and at the edges of each week.
              const left = isStart || c.dow === 0 ? '18px' : 0;
              const right = isEnd || c.dow === 6 ? '18px' : 0;
              return (
                <ButtonBase
                  key={c.iso}
                  aria-label={new Date(`${c.iso}T00:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
                  aria-pressed={edge}
                  aria-current={c.iso === today ? 'date' : undefined}
                  onClick={() => pickDay(c.iso)}
                  onMouseEnter={() => start && setHover(c.iso)}
                  onFocus={() => start && setHover(c.iso)}
                  sx={{
                    height: 36,
                    fontFamily: 'inherit',
                    fontSize: 14,
                    fontWeight: c.iso === today && !edge ? 700 : 400,
                    fontVariantNumeric: 'tabular-nums',
                    color: edge ? colors.paper : c.iso === today ? colors.greenText : c.inMonth || inRange ? colors.ink : colors.ink500,
                    bgcolor: edge ? colors.green : inRange ? colors.greenSoft : 'transparent',
                    borderRadius: inRange ? `${left} ${right} ${right} ${left}` : '18px',
                    '&:hover': { bgcolor: edge ? colors.green : inRange ? colors.greenSoft : colors.surface },
                    '&:focus-visible': { outline: `2px solid ${colors.green}`, outlineOffset: -2 },
                  }}
                >
                  {c.day}
                </ButtonBase>
              );
            })}
          </Box>
        )}
        {start && !pickMonth && (
          <Typography sx={{ mt: 1.5, fontSize: 12, color: colors.ink600 }}>Select the end date.</Typography>
        )}
      </Popover>
    </>
  );
}
