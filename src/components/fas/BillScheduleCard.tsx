import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import type { BillOccurrence, BillSchedule } from '../../types/fas';
import { colors } from '../../theme/tokens';
import type { ScheduledRun } from '../../state/fasStore';
import { describeSchedule, formatRun, nextRun, SCHEDULE_TIME_ZONES, scheduleZone, zoneInfo } from '../../utils/billSchedule';
import { FORM_FIELD_SX } from './formField';
import { LATENCY, useBusy } from '../../utils/simulate';

const OCCURRENCES: { value: BillOccurrence; label: string }[] = [
  { value: 'daily', label: 'Every day' },
  { value: 'weekly', label: 'Every week' },
  { value: 'biweekly', label: 'Every 2 weeks' },
  { value: 'monthly', label: 'Every month' },
  { value: 'custom', label: 'Custom' },
];

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Days are shown Monday first. */
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

/** 1–28 so every month has the day, plus 0 for the month's last day. */
const MONTH_DAYS = [...Array.from({ length: 28 }, (_, i) => i + 1), 0];
const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
const monthDayLabel = (d: number) => (d === 0 ? 'Last day' : ordinal(d));

/** One setting: its name, what it does, and its control on the right (stacked when the panel is narrow). */
function Row({ label, description, children }: { label: string; description: string; children: ReactNode }) {
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: 'minmax(140px, 22%) minmax(0, 1fr) auto',
        alignItems: 'center',
        columnGap: 4,
        rowGap: 1.25,
        py: 2,
        borderBottom: `1px solid ${colors.line}`,
        '@container (max-width: 680px)': { gridTemplateColumns: 'minmax(0, 1fr)' },
      }}
    >
      <Typography sx={{ fontSize: 14, fontWeight: 500, color: colors.ink }}>{label}</Typography>
      <Typography sx={{ fontSize: 14, color: colors.ink600, maxWidth: 420 }}>{description}</Typography>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', '@container (max-width: 680px)': { justifyContent: 'flex-start' } }}>{children}</Box>
    </Box>
  );
}

/** Round weekday buttons (Mo … Su): one pick for weekly schedules, any number for custom ones. */
function DayCircles({ selected, onToggle, multiple, disabled }: { selected: number[]; onToggle: (day: number) => void; multiple: boolean; disabled?: boolean }) {
  return (
    <Box role={multiple ? 'group' : 'radiogroup'} aria-label="Days" sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
      {DAY_ORDER.map((d) => {
        const on = selected.includes(d);
        return (
          <Tooltip key={d} title={WEEKDAYS[d]}>
            <span>
              <ButtonBase
                role={multiple ? 'checkbox' : 'radio'}
                aria-checked={on}
                aria-label={WEEKDAYS[d]}
                disabled={disabled}
                onClick={() => onToggle(d)}
                sx={{
                  width: 38,
                  height: 38,
                  borderRadius: '50%',
                  fontFamily: 'inherit',
                  fontSize: 13,
                  fontWeight: 600,
                  color: on ? colors.paper : colors.ink800,
                  bgcolor: on ? colors.green : colors.paper,
                  border: `1px solid ${on ? colors.green : colors.line}`,
                  transition: 'background-color 120ms ease, color 120ms ease, border-color 120ms ease',
                  '&:hover': { borderColor: on ? colors.green : colors.ink400 },
                  '&.Mui-disabled': { opacity: on ? 0.6 : 0.5 },
                }}
              >
                {WEEKDAYS[d].slice(0, 2)}
              </ButtonBase>
            </span>
          </Tooltip>
        );
      })}
    </Box>
  );
}

/**
 * Bill schedule: Occurrence, Day(s) and Time, each as a name · description · control row. On each run every
 * franchise it covers gets one bill for its remaining (paid, unbilled) invoices. Used for the global schedule and for
 * a franchise's own schedule; with `inherited`, the rows give way to a one-line summary of the schedule followed.
 * The run details (next run, last run, Run now) sit underneath.
 */
export function BillScheduleCard({
  value,
  onChange,
  disabled,
  lastRun,
  nextAfter,
  onRunNow,
  description = 'Automatically creates one bill per franchise for all paid, unbilled invoices.',
  headerAction,
  inherited,
  sx,
}: {
  value: BillSchedule;
  onChange: (next: BillSchedule) => void;
  disabled?: boolean;
  lastRun: ScheduledRun | null;
  /** The run the next one is counted from; the last run's time when not given. */
  nextAfter?: string | null;
  /** Left out when the role can't run the schedule (no Run now button). */
  onRunNow?: () => void;
  description?: string;
  headerAction?: ReactNode;
  /** Following another schedule (a franchise on the global one): a summary line instead of the fields. */
  inherited?: string;
  sx?: object;
}) {
  const set = (patch: Partial<BillSchedule>) => onChange({ ...value, ...patch });
  const { busy, run } = useBusy();
  const off = disabled;
  // The next run comes after the last one, so a run that just happened isn't shown again.
  const next = nextRun(value, nextAfter === undefined ? (lastRun?.at ?? null) : nextAfter);
  const zone = zoneInfo(scheduleZone(value));

  const setOccurrence = (occurrence: BillOccurrence) =>
    // Custom starts from the weekly day when no days are picked yet.
    set({ occurrence, ...(occurrence === 'custom' && !value.weekdays.length && { weekdays: [value.weekday] }) });
  const toggleCustomDay = (d: number) => set({ weekdays: value.weekdays.includes(d) ? value.weekdays.filter((x) => x !== d) : [...value.weekdays, d] });

  const dayRow =
    value.occurrence === 'monthly' ? (
      <Row label="Day of month" description="The day of the month bills are created; past the month's end means its last day.">
        <TextField
          select
          size="small"
          value={String(value.monthDay)}
          disabled={off}
          onChange={(e) => set({ monthDay: Number(e.target.value) })}
          slotProps={{ select: { SelectDisplayProps: { 'aria-label': 'Day of month' } } }}
          sx={{ ...FORM_FIELD_SX, width: 160 }}
        >
          {MONTH_DAYS.map((d) => (
            <MenuItem key={d} value={String(d)} sx={{ fontSize: 13 }}>
              {monthDayLabel(d)}
            </MenuItem>
          ))}
        </TextField>
      </Row>
    ) : value.occurrence === 'custom' ? (
      <Row label="Days" description="The weekdays bills are created on.">
        <DayCircles multiple selected={value.weekdays} onToggle={toggleCustomDay} disabled={off} />
      </Row>
    ) : value.occurrence === 'daily' ? null : (
      <Row label="Day" description={`The weekday bills are created on${value.occurrence === 'biweekly' ? ', every other week' : ''}.`}>
        <DayCircles multiple={false} selected={[value.weekday]} onToggle={(d) => set({ weekday: d })} disabled={off} />
      </Row>
    );

  return (
    <>
      <Box sx={{ mt: 3, containerType: 'inline-size', ...sx }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
          <Typography component="h3" sx={{ fontSize: 16, fontWeight: 700, lineHeight: '24px', color: colors.ink }}>
            Bill schedule
          </Typography>
          {headerAction}
        </Box>
        <Typography sx={{ mt: 0.25, fontSize: 13, color: colors.ink600 }}>{description}</Typography>
        {inherited ? (
          <Box sx={{ mt: 2, px: 2, py: 1.5, borderRadius: '8px', bgcolor: colors.surfaceAlt }}>
            <Typography sx={{ fontSize: 12, color: colors.ink600 }}>{inherited}</Typography>
            <Typography sx={{ mt: 0.25, fontSize: 14, fontWeight: 500, color: colors.ink }}>{describeSchedule(value)}</Typography>
          </Box>
        ) : (
          <Box sx={{ mt: 1.5, borderTop: `1px solid ${colors.line}` }}>
            <Row label="Occurrence" description="How often bills are created.">
              <TextField
                select
                size="small"
                value={value.occurrence}
                disabled={off}
                onChange={(e) => setOccurrence(e.target.value as BillOccurrence)}
                slotProps={{ select: { SelectDisplayProps: { 'aria-label': 'Occurrence' } } }}
                sx={{ ...FORM_FIELD_SX, width: 180 }}
              >
                {OCCURRENCES.map((o) => (
                  <MenuItem key={o.value} value={o.value} sx={{ fontSize: 13 }}>
                    {o.label}
                  </MenuItem>
                ))}
              </TextField>

            </Row>
            {dayRow}
            <Row label="Time zone" description="The time zone the schedule runs in.">
              <TextField
                select
                size="small"
                value={zone.value}
                disabled={off}
                onChange={(e) => set({ timeZone: e.target.value })}
                slotProps={{ select: { SelectDisplayProps: { 'aria-label': 'Time zone' }, renderValue: (v) => zoneInfo(String(v)).label } }}
                sx={{ ...FORM_FIELD_SX, width: 240 }}
              >
                {SCHEDULE_TIME_ZONES.map((z) => (
                  <MenuItem key={z.value} value={z.value} sx={{ fontSize: 13 }}>
                    {z.label} (e.g., {z.example})
                  </MenuItem>
                ))}
              </TextField>
            </Row>
            <Row label={`Time (${zone.short})`} description={`The time of day the run happens, in ${zone.label}.`}>
              <TextField
                size="small"
                type="time"
                value={value.time}
                disabled={off}
                onChange={(e) => e.target.value && set({ time: e.target.value })}
                slotProps={{ htmlInput: { 'aria-label': `Time, ${zone.label}`, step: 300 } }}
                sx={{ ...FORM_FIELD_SX, width: 150 }}
              />
            </Row>
          </Box>
        )}
      </Box>
      <Box sx={{ mt: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
        <Box sx={{ minWidth: 0 }}>
          {next && (
            <Typography sx={{ fontSize: 13, color: colors.ink600 }}>
              Next run:{' '}
              <Box component="span" sx={{ color: colors.ink, fontWeight: 600 }}>
                {formatRun(next, zone.value)}
              </Box>
            </Typography>
          )}
          {lastRun && (
            <Typography sx={{ mt: 0.25, fontSize: 13, color: colors.ink600 }}>
              Last run{lastRun.manual ? ' (Run now)' : ''} {formatRun(lastRun.at, zone.value)}:{' '}
              {lastRun.created
                ? `${lastRun.created} ${lastRun.created === 1 ? 'bill' : 'bills'} from ${lastRun.included} ${lastRun.included === 1 ? 'invoice' : 'invoices'}`
                : 'no remaining invoices to bill'}
            </Typography>
          )}
        </Box>
        {onRunNow && (
          <Button
            variant="outlined"
            disabled={disabled}
            loading={busy === 'run'}
            onClick={() => run('run', LATENCY.runNow, onRunNow)}
            sx={{ height: 36, px: 1.5, borderRadius: '8px', borderColor: colors.line, color: colors.ink800, bgcolor: colors.paper, fontSize: 14, fontWeight: 500, textTransform: 'none', '&:hover': { borderColor: colors.line, bgcolor: colors.surface } }}
          >
            Run now
          </Button>
        )}
      </Box>
    </>
  );
}
