import { useEffect, useState, type MouseEvent } from 'react';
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
import { sg } from '../signal/signalTokens';
import { formatDate } from '../../utils/payable';
import { centralNow, todayIso, type DateRange } from '../../utils/period';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
/** FAS look, and the Signal platform look (franchise owner pages): smaller, lighter, sg greys. */
const LOOKS = {
  fas: {
    cell: 44, day: 36, dayFont: 14, titleFont: 16, weekFont: 13, radius: '12px', pad: 2.5, shadow: '0 8px 24px rgba(16, 24, 40, 0.08)',
    ink: colors.ink, text: colors.ink800, muted: colors.ink600, faint: colors.ink500, icon: colors.ink700, line: colors.line, hover: colors.surface,
    accent: colors.green, soft: colors.greenSoft, today: colors.greenText, fieldText: colors.ink, fieldMuted: colors.ink700, fieldHover: colors.ink500,
  },
  signal: {
    cell: 36, day: 32, dayFont: 13, titleFont: 14, weekFont: 12, radius: '8px', pad: 2, shadow: '0 4px 16px rgba(0, 0, 0, 0.06)',
    ink: sg.ink, text: sg.body, muted: sg.subtle, faint: sg.slash, icon: sg.icon, line: sg.line, hover: sg.tile,
    accent: sg.accent, soft: sg.accentSoft, today: sg.accent, fieldText: sg.body, fieldMuted: sg.muted, fieldHover: sg.slash,
  },
};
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
  signal = false,
  openAt,
  onClose,
}: {
  value: DateRange | null;
  onChange: (range: DateRange) => void;
  placeholder?: string;
  /** Signal platform look, for the franchise owner pages. */
  signal?: boolean;
  /** Opened from elsewhere (a dropdown's "Custom range"): the calendar opens at this element and the field is hidden. */
  openAt?: HTMLElement | null;
  onClose?: () => void;
}) {
  const t = signal ? LOOKS.signal : LOOKS.fas;
  const CELL = t.cell;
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

  const open = (e: MouseEvent<HTMLElement>) => openFrom(e.currentTarget);
  const openFrom = (el: HTMLElement) => {
    const base = new Date(`${value?.to ?? today}T00:00:00`);
    setView({ year: base.getFullYear(), month: base.getMonth() });
    setPickMonth(false);
    setStart(null);
    setHover(null);
    setAnchor(el);
  };
  const close = () => {
    setAnchor(null);
    onClose?.();
  };
  useEffect(() => {
    if (openAt) openFrom(openAt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openAt]);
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
    width: signal ? 28 : 32,
    height: signal ? 28 : 32,
    borderRadius: signal ? '6px' : undefined,
    color: t.icon,
    '&:hover': { bgcolor: t.hover, color: t.ink },
  };

  return (
    <>
      {openAt === undefined && (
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
          border: `1px solid ${anchor ? t.accent : t.line}`,
          boxShadow: anchor ? `0 0 0 3px ${t.soft}` : 'none',
          bgcolor: colors.paper,
          fontFamily: 'inherit',
          fontSize: 13,
          fontWeight: signal ? 400 : 500,
          color: value ? t.fieldText : t.fieldMuted,
          whiteSpace: 'nowrap',
          fontVariantNumeric: 'tabular-nums',
          transition: 'border-color 120ms ease, box-shadow 120ms ease',
          '&:hover': { borderColor: anchor ? t.accent : t.fieldHover },
          '&:focus-visible': { borderColor: t.accent, boxShadow: `0 0 0 3px ${t.soft}` },
        }}
      >
        {label}
        <Box component="span" sx={{ display: 'grid', placeItems: 'center', width: 28, height: 28, borderRadius: '6px', bgcolor: signal ? 'transparent' : colors.surface, color: t.icon }}>
          <CalendarTodayOutlined sx={{ fontSize: 16 }} />
        </Box>
      </ButtonBase>
      )}

      <Popover
        open={!!anchor}
        anchorEl={anchor}
        onClose={close}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { role: 'dialog', 'aria-label': 'Choose a date range', sx: { mt: 1, p: t.pad, borderRadius: t.radius, border: `1px solid ${t.line}`, boxShadow: t.shadow } } }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: signal ? 1.5 : 2, width: CELL * 7 }}>
          <ButtonBase
            aria-label={pickMonth ? 'Back to days' : 'Choose a month'}
            onClick={() => setPickMonth((m) => !m)}
            sx={{ height: signal ? 28 : 32, pl: 1, pr: 0.25, borderRadius: '6px', fontFamily: 'inherit', fontSize: t.titleFont, fontWeight: 500, color: t.ink, '&:hover': { bgcolor: t.hover } }}
          >
            {pickMonth ? view.year : `${MONTHS[view.month]} ${view.year}`}
            <ArrowDropDownRounded sx={{ ml: 0.5, color: t.muted, transform: pickMonth ? 'rotate(180deg)' : 'none', transition: 'transform 120ms ease' }} />
          </ButtonBase>
          <Box sx={{ display: 'flex', gap: 0.5 }}>
            <IconButton aria-label={pickMonth ? 'Previous year' : 'Previous month'} onClick={() => step(-1)} sx={nav}>
              <ChevronLeftRounded sx={{ fontSize: signal ? 18 : 22 }} />
            </IconButton>
            <IconButton aria-label={pickMonth ? 'Next year' : 'Next month'} onClick={() => step(1)} sx={nav}>
              <ChevronRightRounded sx={{ fontSize: signal ? 18 : 22 }} />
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
                    height: signal ? 32 : 40,
                    borderRadius: signal ? '6px' : '20px',
                    fontFamily: 'inherit',
                    fontSize: t.dayFont,
                    color: on ? colors.paper : t.text,
                    bgcolor: on ? t.accent : 'transparent',
                    '&:hover': { bgcolor: on ? t.accent : t.hover },
                  }}
                >
                  {m.slice(0, 3)}
                </ButtonBase>
              );
            })}
          </Box>
        ) : (
          <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(7, ${CELL}px)`, rowGap: signal ? 0.5 : 1 }} onMouseLeave={() => setHover(null)}>
            {WEEKDAYS.map((d, i) => (
              <Typography key={i} aria-hidden sx={{ height: signal ? 28 : 32, display: 'grid', placeItems: 'center', fontSize: t.weekFont, color: t.muted }}>
                {d}
              </Typography>
            ))}
            {monthCells(view.year, view.month).map((c) => {
              const inRange = !!shown && c.iso >= shown.from && c.iso <= shown.to;
              const isStart = !!shown && c.iso === shown.from;
              const isEnd = !!shown && c.iso === shown.to;
              const edge = isStart || isEnd;
              // The band rounds off at the range's ends and at the edges of each week.
              const r = signal ? '6px' : '18px';
              const left = isStart || c.dow === 0 ? r : 0;
              const right = isEnd || c.dow === 6 ? r : 0;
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
                    height: t.day,
                    fontFamily: 'inherit',
                    fontSize: t.dayFont,
                    fontWeight: c.iso === today && !edge ? (signal ? 600 : 700) : 400,
                    fontVariantNumeric: 'tabular-nums',
                    color: edge ? colors.paper : c.iso === today ? t.today : c.inMonth || inRange ? t.text : t.faint,
                    bgcolor: edge ? t.accent : inRange ? t.soft : 'transparent',
                    borderRadius: inRange ? `${left} ${right} ${right} ${left}` : r,
                    '&:hover': { bgcolor: edge ? t.accent : inRange ? t.soft : t.hover },
                    '&:focus-visible': { outline: `2px solid ${t.accent}`, outlineOffset: -2 },
                  }}
                >
                  {c.day}
                </ButtonBase>
              );
            })}
          </Box>
        )}
        {start && !pickMonth && (
          <Typography sx={{ mt: 1.5, fontSize: 12, color: t.muted }}>Select the end date.</Typography>
        )}
      </Popover>
    </>
  );
}
