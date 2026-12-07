import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import type { BillOccurrence, BillSchedule } from '../../types/fas';
import { colors } from '../../theme/tokens';
import type { ScheduledRun } from '../../state/fasStore';
import { SCHEDULE_TZ_LABEL, describeSchedule, formatRun, nextRun } from '../../utils/billSchedule';
import { StatusChip } from '../ui/StatusChip';
import { FORM_FIELD_SX } from './formField';
import { SettingsTable } from './SettingsTable';
import { LATENCY, useBusy } from '../../utils/simulate';

const OCCURRENCES: { value: BillOccurrence; label: string }[] = [
  { value: 'daily', label: 'Every day' },
  { value: 'weekly', label: 'Every week' },
  { value: 'biweekly', label: 'Every 2 weeks' },
  { value: 'monthly', label: 'Every month' },
  { value: 'custom', label: 'Custom' },
];

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Custom days are listed and tagged Monday first. */
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const GAP = 4;
/** Room kept for the "+N" tag. */
const COUNT_TAG_WIDTH = 34;

/**
 * Tags on one line inside a field: as many as fit, then a "+N" count tag, so the field never grows.
 * An invisible copy of every tag is measured to decide how many fit.
 */
function FittedTags({ labels }: { labels: string[] }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(labels.length);
  const key = labels.join('|');
  useLayoutEffect(() => {
    const box = boxRef.current;
    const measure = measureRef.current;
    if (!box || !measure) return undefined;
    // The observer reports once on observe, then on every resize.
    const ro = new ResizeObserver(() => {
      const widths = Array.from(measure.children, (c) => (c as HTMLElement).offsetWidth);
      let used = 0;
      let n = 0;
      for (const [i, w] of widths.entries()) {
        const left = widths.length - (i + 1);
        if (used + (n ? GAP : 0) + w + (left ? GAP + COUNT_TAG_WIDTH : 0) > box.clientWidth) break;
        used += (n ? GAP : 0) + w;
        n += 1;
      }
      setVisible(n);
    });
    ro.observe(box);
    return () => ro.disconnect();
  }, [key]);
  return (
    <Box ref={boxRef} sx={{ position: 'relative', display: 'flex', alignItems: 'center', gap: `${GAP}px`, width: '100%', minWidth: 0, overflow: 'hidden' }}>
      {labels.slice(0, visible).map((l) => (
        <StatusChip key={l} label={l} />
      ))}
      {labels.length > visible && <StatusChip label={`+${labels.length - visible}`} />}
      <Box ref={measureRef} aria-hidden sx={{ position: 'absolute', top: 0, left: 0, display: 'flex', gap: `${GAP}px`, visibility: 'hidden', pointerEvents: 'none' }}>
        {labels.map((l) => (
          <StatusChip key={l} label={l} />
        ))}
      </Box>
    </Box>
  );
}

/** 1–28 so every month has the day, plus 0 for the month's last day. */
const MONTH_DAYS = [...Array.from({ length: 28 }, (_, i) => i + 1), 0];
const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
const monthDayLabel = (d: number) => (d === 0 ? 'Last day' : ordinal(d));

/**
 * Bill schedule: a Setting | Description | Value table of Occurrence, Day, Start date and Time. On each run every franchise it covers gets one bill for
 * its remaining (paid, unbilled) invoices. Used for the global schedule and for a franchise's own schedule; with
 * `inherited`, the fields give way to a one-line summary of the schedule being followed.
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

  const select = (label: string, current: string | number, onValue: (v: string) => void, options: { value: string | number; label: string }[]) => (
    <TextField
      select
      fullWidth
      size="small"
      value={String(current)}
      disabled={off}
      onChange={(e) => onValue(e.target.value)}
      slotProps={{ select: { SelectDisplayProps: { 'aria-label': label } } }}
      sx={FORM_FIELD_SX}
    >
      {options.map((o) => (
        <MenuItem key={o.value} value={String(o.value)} sx={{ fontSize: 13 }}>
          {o.label}
        </MenuItem>
      ))}
    </TextField>
  );

  /** Custom: pick any weekdays with checkboxes; closed, the picks show as tags with a "+N" for the rest. */
  const daysSelect = (
    <TextField
      select
      fullWidth
      size="small"
      value={value.weekdays.map(String)}
      disabled={off}
      onChange={(e) => {
        const picked = e.target.value as unknown as string[];
        set({ weekdays: picked.map(Number) });
      }}
      slotProps={{
        select: {
          multiple: true,
          displayEmpty: true,
          SelectDisplayProps: { 'aria-label': 'Days' },
          renderValue: (picked) => {
            const days = (picked as string[]).map(Number);
            return days.length ? (
              <FittedTags labels={DAY_ORDER.filter((d) => days.includes(d)).map((d) => WEEKDAYS[d].slice(0, 3))} />
            ) : (
              <Box component="span" sx={{ color: colors.ink500 }}>Select days</Box>
            );
          },
        },
      }}
      sx={{ ...FORM_FIELD_SX, '& .MuiSelect-select': { display: 'flex', alignItems: 'center', minWidth: 0 } }}
    >
      {DAY_ORDER.map((d) => (
        <MenuItem key={d} value={String(d)} sx={{ fontSize: 13, py: 0.25, pl: 1 }}>
          <Checkbox size="small" checked={value.weekdays.includes(d)} tabIndex={-1} disableRipple sx={{ p: 0.75, mr: 0.5 }} />
          {WEEKDAYS[d]}
        </MenuItem>
      ))}
    </TextField>
  );

  return (
    <>
      <Box sx={{ mt: 3, ...sx }}>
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
        // Setting | Description | Value, one row per field.
        <SettingsTable
          rows={[
            {
              key: 'occurrence',
              label: 'Occurrence',
              description: 'How often bills are created.',
              control: select('Occurrence', value.occurrence, (v) => {
                const occurrence = v as BillOccurrence;
                // Custom starts from the weekly day when no days are picked yet.
                set({ occurrence, ...(occurrence === 'custom' && !value.weekdays.length && { weekdays: [value.weekday] }) });
              }, OCCURRENCES),
            },
            value.occurrence === 'monthly'
              ? { key: 'day', label: 'Day of month', description: "The day of the month bills are created; past the month's end means its last day.", control: select('Day of month', value.monthDay, (v) => set({ monthDay: Number(v) }), MONTH_DAYS.map((d) => ({ value: d, label: monthDayLabel(d) }))) }
              : value.occurrence === 'daily'
                ? { key: 'day', label: 'Day', description: 'Daily schedules run every day.', control: <TextField fullWidth size="small" value="Every day" disabled slotProps={{ htmlInput: { 'aria-label': 'Day' } }} sx={FORM_FIELD_SX} /> }
                : value.occurrence === 'custom'
                  ? { key: 'day', label: 'Days', description: 'The weekdays bills are created on.', control: daysSelect }
                  : { key: 'day', label: 'Day', description: `The weekday bills are created on${value.occurrence === 'biweekly' ? ', every other week' : ''}.`, control: select('Day', value.weekday, (v) => set({ weekday: Number(v) }), WEEKDAYS.map((label, i) => ({ value: i, label }))) },
            {
              key: 'start',
              label: 'Start date',
              description: 'The first day the schedule can run.',
              control: (
                <TextField
                  fullWidth
                  size="small"
                  type="date"
                  value={value.startDate}
                  disabled={off}
                  onChange={(e) => e.target.value && set({ startDate: e.target.value })}
                  slotProps={{ htmlInput: { 'aria-label': 'Start date' } }}
                  sx={FORM_FIELD_SX}
                />
              ),
            },
            {
              key: 'time',
              label: `Time (${SCHEDULE_TZ_LABEL})`,
              description: 'The time of day the run happens, in Pacific Time.',
              control: (
                <TextField
                  fullWidth
                  size="small"
                  type="time"
                  value={value.time}
                  disabled={off}
                  onChange={(e) => e.target.value && set({ time: e.target.value })}
                  slotProps={{ htmlInput: { 'aria-label': 'Time, Pacific Time', step: 300 } }}
                  sx={FORM_FIELD_SX}
                />
              ),
            },
          ]}
        />
        )}
      </Box>
      <Box sx={{ mt: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
        <Box sx={{ minWidth: 0 }}>
          {next && (
            <Typography sx={{ fontSize: 13, color: colors.ink600 }}>
              Next run:{' '}
              <Box component="span" sx={{ color: colors.greenText, fontWeight: 600 }}>
                {formatRun(next)}
              </Box>
            </Typography>
          )}
          {lastRun && (
            <Typography sx={{ mt: 0.25, fontSize: 13, color: colors.ink600 }}>
              Last run{lastRun.manual ? ' (Run now)' : ''} {formatRun(lastRun.at)}:{' '}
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
