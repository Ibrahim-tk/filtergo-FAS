import type { BillSchedule } from '../types/fas';

const parseDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dayOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const dayMs = 24 * 60 * 60 * 1000;

/** The schedule's run time on a given day. */
function at(day: Date, time: string) {
  const [h, m] = (time || '00:00').split(':').map(Number);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m);
}

/** YYYY-MM-DDTHH:MM in local time; sorts as text. */
export function isoDateTime(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** The schedule's day in a given month (a "last day" or a day past the month's end clamps to its last day). */
function monthRun(s: BillSchedule, year: number, month: number) {
  const last = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, s.monthDay === 0 ? last : Math.min(s.monthDay, last));
}

/** Weekly and every two weeks: the first chosen weekday on or after the start date anchors the cycle. */
function weeklyAnchor(s: BillSchedule) {
  const start = parseDate(s.startDate);
  return addDays(start, (s.weekday - start.getDay() + 7) % 7);
}

/** Custom: the nearest chosen weekday from `d`, looking forward (dir 1) or back (dir -1) up to a week. */
function nearestWeekday(s: BillSchedule, d: Date, dir: 1 | -1): Date | null {
  for (let i = 0; i < 7; i += 1) {
    const day = addDays(d, i * dir);
    if (s.weekdays.includes(day.getDay())) return day;
  }
  return null;
}

/** The first run day on or after `from` (ignoring the start date), or null when no day is chosen. */
function runDayOnOrAfter(s: BillSchedule, from: Date): Date | null {
  if (s.occurrence === 'daily') return from;
  if (s.occurrence === 'custom') return nearestWeekday(s, from, 1);
  if (s.occurrence === 'monthly') {
    const d = monthRun(s, from.getFullYear(), from.getMonth());
    return d >= from ? d : monthRun(s, from.getFullYear(), from.getMonth() + 1);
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
    const thisMonth = monthRun(s, to.getFullYear(), to.getMonth());
    d = thisMonth <= to ? thisMonth : monthRun(s, to.getFullYear(), to.getMonth() - 1);
  } else {
    const step = s.occurrence === 'biweekly' ? 14 : 7;
    const anchor = weeklyAnchor(s);
    if (anchor > to) return null;
    d = addDays(anchor, Math.floor(Math.round((to.getTime() - anchor.getTime()) / dayMs) / step) * step);
  }
  return d && d >= start ? d : null;
}

/** The next run (date and time) from now on, after `lastRun` if there was one. */
export function nextRun(s: BillSchedule, lastRun: string | null, now = new Date()): Date | null {
  if (!s.startDate) return null;
  const start = parseDate(s.startDate);
  let day = runDayOnOrAfter(s, start > dayOf(now) ? start : dayOf(now));
  for (let i = 0; i < 3 && day; i += 1) {
    const run = at(day, s.time);
    if (run >= now && (!lastRun || isoDateTime(run) > lastRun)) return run;
    day = runDayOnOrAfter(s, addDays(day, 1));
  }
  return null;
}

/** The latest run (date and time) that has come, or null before the first one. */
function lastDue(s: BillSchedule, now: Date): Date | null {
  if (!s.startDate) return null;
  const day = runDayOnOrBefore(s, dayOf(now));
  if (!day) return null;
  if (at(day, s.time) <= now) return at(day, s.time);
  const earlier = runDayOnOrBefore(s, addDays(day, -1));
  return earlier ? at(earlier, s.time) : null;
}

/** A run is due when the schedule's latest run time has come since the last run. */
export function isRunDue(s: BillSchedule, lastRun: string | null, now = new Date()) {
  const due = lastDue(s, now);
  return !!due && (!lastRun || lastRun < isoDateTime(due));
}

/** "12/09/2026, 9:00 AM" from a Date or a YYYY-MM-DDTHH:MM string. */
export function formatRun(d: Date | string) {
  const date = typeof d === 'string' ? new Date(d) : d;
  return date.toLocaleString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}
