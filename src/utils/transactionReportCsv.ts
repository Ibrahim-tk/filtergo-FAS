import type { DateRange } from './period';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const parts = (iso: string) => iso.split('-').map(Number) as [number, number, number];
const lastDay = (y: number, m: number) => new Date(y, m, 0).getDate();

/** The report period line as QuickBooks writes it: "January-December, 2026", "December 2026", "June 25 - July 8, 2026". */
export function reportPeriodLabel(range: DateRange | null): string {
  if (!range) return 'All Dates';
  const [fy, fm, fd] = parts(range.from);
  const [ty, tm, td] = parts(range.to);
  const wholeMonths = fd === 1 && td === lastDay(ty, tm);
  if (wholeMonths && fy === ty) return fm === tm ? `${MONTHS[fm - 1]} ${fy}` : `${MONTHS[fm - 1]}-${MONTHS[tm - 1]}, ${fy}`;
  if (range.from === range.to) return `${MONTHS[fm - 1]} ${fd}, ${fy}`;
  return fy === ty
    ? `${MONTHS[fm - 1]} ${fd} - ${MONTHS[tm - 1]} ${td}, ${ty}`
    : `${MONTHS[fm - 1]} ${fd}, ${fy} - ${MONTHS[tm - 1]} ${td}, ${ty}`;
}

/** The report's period; for all dates, the months its rows span ("June-December, 2026"), as QuickBooks names them. */
export function reportPeriodFor(range: DateRange | null, dates: string[]): string {
  if (range || !dates.length) return reportPeriodLabel(range);
  const sorted = [...dates].sort();
  const last = sorted[sorted.length - 1];
  const [y, m] = last.split('-').map(Number);
  return reportPeriodLabel({ from: `${sorted[0].slice(0, 7)}-01`, to: `${last.slice(0, 7)}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}` });
}

/** MM/DD/YYYY, as the QuickBooks report prints dates. */
export const qboDate = (iso: string) => {
  const [y, m, d] = iso.split('-');
  return `${m}/${d}/${y}`;
};

/** 1,090.00 / -62.00: two decimals with thousands separators, no currency sign. */
export const qboAmount = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/**
 * QuickBooks Transaction Report as CSV: company, report name and period on top, a blank row, the column headers
 * (first column left for the group), the group's code on its own row, its lines, then its total and the grand total.
 */
export function transactionReportCsv({
  company,
  period,
  group,
  headers,
  rows,
  totals,
}: {
  company: string;
  period: string;
  /** The vendor code the lines group under (FG-00001). */
  group: string;
  headers: string[];
  rows: string[][];
  /** Values for the total rows, by header (e.g. { Amount: '3,353.05' }). */
  totals: Record<string, string>;
}): string {
  const width = headers.length + 1;
  const line = (cells: string[]) => [...cells, ...Array(Math.max(0, width - cells.length)).fill('')].map(esc).join(',');
  const totalRow = (label: string) => line([label, ...headers.map((h) => totals[h] ?? '')]);
  return [
    line([company]),
    line(['Transaction Report']),
    line([period]),
    line([]),
    line(['', ...headers]),
    line([group]),
    ...rows.map((r) => line(['', ...r])),
    totalRow(`Total for ${group}`),
    totalRow('TOTAL'),
  ].join('\n');
}
