import { formatDateShort } from './payable';

/**
 * Quick period for stat strips: today, this week (Monday to Sunday), this month, or all time.
 * Layout E uses its own set: all time, the last 7 days (today and the 6 before), or last calendar month.
 */
export type StatPeriod = 'all' | 'today' | 'week' | 'month' | 'last7' | 'lastMonth';

export const STAT_PERIOD_LABEL: Record<StatPeriod, string> = {
  all: 'All',
  today: 'Today',
  week: 'This week',
  month: 'This month',
  last7: 'Last 7 days',
  lastMonth: 'Last month',
};

/** The switch's options in layouts B, C and D (and the dashboard). */
export const STAT_PERIODS: StatPeriod[] = ['all', 'today', 'week', 'month'];
/** Layout E's options; "Custom" sits after these. */
export const STAT_PERIODS_E: StatPeriod[] = ['all', 'last7', 'lastMonth'];

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** ISO date bounds (inclusive) for a stat period, plus a short label for the range. */
export function statPeriodRange(period: StatPeriod, now = new Date()) {
  const [start, end] =
    period === 'all'
      ? [new Date(0), new Date(8640000000000000)]
      : period === 'today'
        ? [now, now]
        : period === 'month'
          ? [new Date(now.getFullYear(), now.getMonth(), 1), new Date(now.getFullYear(), now.getMonth() + 1, 0)]
          : period === 'last7'
            ? [new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6), now]
            : period === 'lastMonth'
              ? [new Date(now.getFullYear(), now.getMonth() - 1, 1), new Date(now.getFullYear(), now.getMonth(), 0)]
              : (() => {
              const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
              return [monday, new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6)];
            })();
  const from = iso(start);
  const to = iso(end);
  const label = period === 'all' ? 'All time' : from === to ? formatDateShort(from) : `${formatDateShort(from)} – ${formatDateShort(to)}`;
  const contains = (d?: string) => !!d && d >= from && d <= to;
  return { from, to, label, contains };
}

/** A custom date range (inclusive ISO dates), for the "Custom" period. */
export type DateRange = { from: string; to: string };

/** Same shape as statPeriodRange, for a custom range; swaps the ends if they come in reversed. */
export function customRange({ from, to }: DateRange) {
  const [a, b] = from <= to ? [from, to] : [to, from];
  const label = a === b ? formatDateShort(a) : `${formatDateShort(a)} – ${formatDateShort(b)}`;
  const contains = (d?: string) => !!d && d >= a && d <= b;
  return { from: a, to: b, label, contains };
}

/** Today's date as YYYY-MM-DD in local time. */
export const todayIso = () => iso(new Date());
