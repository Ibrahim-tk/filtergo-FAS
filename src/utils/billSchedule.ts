import type { BillSchedule } from '../types/fas';

/**
 * A schedule runs in its own time zone (Central Time unless set), whatever the viewer's own. The math below works on
 * "wall-clock" Dates: a Date whose UTC fields (getUTCFullYear … getUTCMinutes) read the zone's date and time.
 * Run stamps are the same wall clock as YYYY-MM-DDTHH:MM text, so they sort and compare as text.
 */
export const SCHEDULE_TIME_ZONE = 'America/Chicago';
/** Shown next to schedule times when no zone is set. */
export const SCHEDULE_TZ_LABEL = 'CT';

/** The zones a schedule can run in. */
export const SCHEDULE_TIME_ZONES = [
  { value: 'America/Los_Angeles', label: 'Pacific Time', short: 'PT' },
  { value: 'America/Denver', label: 'Mountain Time', short: 'MT' },
  { value: 'America/Chicago', label: 'Central Time', short: 'CT' },
  { value: 'America/New_York', label: 'Eastern Time', short: 'ET' },
];

export const scheduleZone = (s?: Pick<BillSchedule, 'timeZone'> | null) => s?.timeZone || SCHEDULE_TIME_ZONE;
export const zoneInfo = (tz: string) => SCHEDULE_TIME_ZONES.find((z) => z.value === tz) ?? { value: tz, label: tz, short: tz };

const partFormats = new Map<string, Intl.DateTimeFormat>();
function partsIn(tz: string) {
  let f = partFormats.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    partFormats.set(tz, f);
  }
  return f;
}

/** The wall clock in a zone at a real instant. */
export function toWall(instant: Date, tz = SCHEDULE_TIME_ZONE): Date {
  const p = Object.fromEntries(partsIn(tz).formatToParts(instant).map((x) => [x.type, x.value]));
  return new Date(Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second));
}

/** The real instant a wall-clock time in a zone stands for (standard or daylight time, whichever is in force then). */
export function fromWall(wall: Date, tz = SCHEDULE_TIME_ZONE): Date {
  const guess = wall.getTime();
  const offset = (t: number) => toWall(new Date(t), tz).getTime() - t;
  const first = guess - offset(guess);
  return new Date(guess - offset(first));
}

export const toPacific = (instant: Date) => toWall(instant);
export const fromPacific = (wall: Date) => fromWall(wall);

/** Today in the schedule zone (Central Time), YYYY-MM-DD. */
export function pacificToday(now = new Date()) {
  return isoDateTime(toPacific(now)).slice(0, 10);
}

const parseDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
const addDays = (d: Date, n: number) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + n));
const dayOf = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const dayMs = 24 * 60 * 60 * 1000;

/** The schedule's run time on a given day. */
function at(day: Date, time: string) {
  const [h, m] = (time || '00:00').split(':').map(Number);
  return new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), h, m));
}

/** YYYY-MM-DDTHH:MM of a wall-clock Date; sorts as text. */
export function isoDateTime(wall: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${wall.getUTCFullYear()}-${pad(wall.getUTCMonth() + 1)}-${pad(wall.getUTCDate())}T${pad(wall.getUTCHours())}:${pad(wall.getUTCMinutes())}`;
}

/** The run stamp for now, in a schedule's zone (Central Time by default). */
export function pacificStamp(now = new Date(), tz = SCHEDULE_TIME_ZONE) {
  return isoDateTime(toWall(now, tz));
}

/** The schedule's day in a given month (a "last day" or a day past the month's end clamps to its last day). */
function monthRun(s: BillSchedule, year: number, month: number) {
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, s.monthDay === 0 ? last : Math.min(s.monthDay, last)));
}

/** Weekly and every two weeks: the first chosen weekday on or after the start date anchors the cycle. */
function weeklyAnchor(s: BillSchedule) {
  const start = parseDate(s.startDate);
  return addDays(start, (s.weekday - start.getUTCDay() + 7) % 7);
}

/** Custom: the nearest chosen weekday from `d`, looking forward (dir 1) or back (dir -1) up to a week. */
function nearestWeekday(s: BillSchedule, d: Date, dir: 1 | -1): Date | null {
  for (let i = 0; i < 7; i += 1) {
    const day = addDays(d, i * dir);
    if (s.weekdays.includes(day.getUTCDay())) return day;
  }
  return null;
}

/** The first run day on or after `from` (ignoring the start date), or null when no day is chosen. */
function runDayOnOrAfter(s: BillSchedule, from: Date): Date | null {
  if (s.occurrence === 'daily') return from;
  if (s.occurrence === 'custom') return nearestWeekday(s, from, 1);
  if (s.occurrence === 'monthly') {
    const d = monthRun(s, from.getUTCFullYear(), from.getUTCMonth());
    return d >= from ? d : monthRun(s, from.getUTCFullYear(), from.getUTCMonth() + 1);
  }
  const step = s.occurrence === 'biweekly' ? 14 : 7;
  const anchor = weeklyAnchor(s);
  if (anchor >= from) return anchor;
  const cycles = Math.ceil(Math.round((from.getTime() - anchor.getTime()) / dayMs) / step);
  return addDays(anchor, cycles * step);
}

/** The latest run day on or before `to`, or null before the first one. */
function runDayOnOrBefore(s: BillSchedule, to: Date): Date | null {
  const start = parseDate(s.startDate);
  let d: Date | null;
  if (s.occurrence === 'daily') d = to;
  else if (s.occurrence === 'custom') d = nearestWeekday(s, to, -1);
  else if (s.occurrence === 'monthly') {
    const thisMonth = monthRun(s, to.getUTCFullYear(), to.getUTCMonth());
    d = thisMonth <= to ? thisMonth : monthRun(s, to.getUTCFullYear(), to.getUTCMonth() - 1);
  } else {
    const step = s.occurrence === 'biweekly' ? 14 : 7;
    const anchor = weeklyAnchor(s);
    if (anchor > to) return null;
    d = addDays(anchor, Math.floor(Math.round((to.getTime() - anchor.getTime()) / dayMs) / step) * step);
  }
  return d && d >= start ? d : null;
}

/** The next run from now on, after `lastRun` if there was one, as a wall-clock Date in the schedule's zone. */
export function nextRun(s: BillSchedule, lastRun: string | null, now = new Date()): Date | null {
  if (!s.startDate) return null;
  const wallNow = toWall(now, scheduleZone(s));
  const start = parseDate(s.startDate);
  let day = runDayOnOrAfter(s, start > dayOf(wallNow) ? start : dayOf(wallNow));
  for (let i = 0; i < 3 && day; i += 1) {
    const run = at(day, s.time);
    if (run >= wallNow && (!lastRun || isoDateTime(run) > lastRun)) return run;
    day = runDayOnOrAfter(s, addDays(day, 1));
  }
  return null;
}

/** The latest run that has come (schedule wall clock), or null before the first one. */
function lastDue(s: BillSchedule, wallNow: Date): Date | null {
  if (!s.startDate) return null;
  const day = runDayOnOrBefore(s, dayOf(wallNow));
  if (!day) return null;
  if (at(day, s.time) <= wallNow) return at(day, s.time);
  const earlier = runDayOnOrBefore(s, addDays(day, -1));
  return earlier ? at(earlier, s.time) : null;
}

/** A run is due when the schedule's latest run time (in its zone) has come since the last run. */
export function isRunDue(s: BillSchedule, lastRun: string | null, now = new Date()) {
  const due = lastDue(s, toWall(now, scheduleZone(s)));
  return !!due && (!lastRun || lastRun < isoDateTime(due));
}

/** PST or PDT (EST, CDT, …) at a wall-clock time in a zone. */
function zoneAbbr(wall: Date, tz: string) {
  const name = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'short' })
    .formatToParts(fromWall(wall, tz))
    .find((p) => p.type === 'timeZoneName')?.value;
  return name ?? zoneInfo(tz).short;
}

/** "12/09/26, 9:00 AM PST" from a wall-clock Date or a YYYY-MM-DDTHH:MM run stamp in the zone (Central by default). */
export function formatRun(d: Date | string, tz = SCHEDULE_TIME_ZONE) {
  const wall = typeof d === 'string' ? new Date(`${d}:00Z`) : d;
  const text = wall.toLocaleString('en-US', { timeZone: 'UTC', month: '2-digit', day: '2-digit', year: '2-digit', hour: 'numeric', minute: '2-digit' });
  return `${text} ${zoneAbbr(wall, tz)}`;
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;

/** "Every week on Wednesday at 9:00 AM PT", "Every month on the last day at 9:00 AM PT", … */
export function describeSchedule(s: BillSchedule) {
  const [h, m] = (s.time || '00:00').split(':').map(Number);
  const time = new Date(Date.UTC(2000, 0, 1, h, m)).toLocaleTimeString('en-US', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' });
  const days = [1, 2, 3, 4, 5, 6, 0].filter((d) => s.weekdays.includes(d)).map((d) => DAY_NAMES[d].slice(0, 3));
  const when =
    s.occurrence === 'daily'
      ? 'Every day'
      : s.occurrence === 'monthly'
        ? `Every month on the ${s.monthDay === 0 ? 'last day' : ordinal(s.monthDay)}`
        : s.occurrence === 'custom'
          ? days.length ? `Every ${days.join(', ')}` : 'No days selected'
          : `${s.occurrence === 'biweekly' ? 'Every 2 weeks' : 'Every week'} on ${DAY_NAMES[s.weekday]}`;
  return `${when} at ${time} ${zoneInfo(scheduleZone(s)).short}`;
}
