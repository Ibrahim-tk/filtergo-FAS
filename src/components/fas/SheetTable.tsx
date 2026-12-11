import { StatusChip } from '../ui/StatusChip';
import { headerCase } from '../../utils/headerCase';
import { tableCellSx, tableHeadSx } from './tableStyles';
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Box from '@mui/material/Box';
import SwapVertRounded from '@mui/icons-material/SwapVertRounded';
import Button from '@mui/material/Button';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableFooter from '@mui/material/TableFooter';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tooltip from '@mui/material/Tooltip';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';
import Skeleton from '@mui/material/Skeleton';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import ViewColumnOutlined from '@mui/icons-material/ViewColumnOutlined';
import { TableCheckbox } from '../ui/TableCheckbox';
import { TablePager } from '../ui/TablePager';
import { InfoTip } from './FranchiseDetailHeader';
import { downloadCsv, formatMoney, round2, toCsv } from '../../utils/payable';
import { usePolish } from '../../theme/polish';
import { todayIso } from '../../utils/period';
import { colors, layout, motion, transition } from '../../theme/tokens';
import { ColumnCustomizationDialog } from './ColumnCustomizationDialog';
import { outlineButtonE } from './buttonStyles';
import GridViewOutlined from '@mui/icons-material/GridViewOutlined';
import type { ExportTable } from '../../utils/reportExport';

/** The table as shown (every filtered row, the visible columns, money totals) for an Excel or PDF export. */
export type SheetExport = Pick<ExportTable, 'headers' | 'money' | 'rows' | 'totals'>;

export type SheetColumn<T> = {
  id: string;
  /** Header text; also used in Customize and the CSV export. */
  label: string;
  /** Small tag after the header text (layout E rates, e.g. "25%"). */
  tag?: string;
  /** Plain-English line behind a small info icon after the header text. */
  info?: string;
  /** Money columns are right-aligned, tabular and totalled in the footer. */
  money?: boolean;
  /** Money column left out of the footer total (a running balance). */
  noTotal?: boolean;
  width?: number;
  /** A set column width: the column neither grows into spare space nor shrinks. */
  fixedWidth?: number;
  defaultVisible?: boolean;
  /** Raw value for money totals and the CSV export. */
  value: (row: T) => string | number | undefined;
  /** Cell content; defaults to the formatted value. */
  render?: (row: T) => ReactNode;
  /** Bold, ink-coloured text (identifiers and key amounts). */
  strong?: boolean;
  /** Overrides the cell font weight and colour (pinned columns too). */
  weight?: number;
  color?: string;
  /** Sortable column: the current direction, and the header click that flips it. */
  sortDir?: 'asc' | 'desc';
  onSort?: () => void;
  /** No header text (the label still names the column in Customize and the export). */
  hideLabel?: boolean;
  /** Stays on the right edge while the table scrolls sideways (row actions). */
  pinRight?: boolean;
};

type Selection<T> = {
  isSelected: (row: T) => boolean;
  canSelect: (row: T) => boolean;
  onToggle: (row: T) => void;
  onToggleAll: (rows: T[]) => void;
  hint: string;
  /** Why a row can't be selected, shown on its disabled checkbox ("Customer hasn't paid"). */
  disabledReason?: (row: T) => string;
  /** Selects every selectable row, on every page ("Select all 248 billable invoices"). */
  onSelectRows?: (rows: T[]) => void;
  onClearAll?: () => void;
  /** The word before the noun in the select-all bar ("billable"). */
  scopeWord?: string;
  /** Receives the select-all notice to show by the bulk action bar (null when none); the table then doesn't draw it. */
  onSelectAllNotice?: (notice: SelectAllNotice | null) => void;
};

export type SelectAllNotice = { message: string; action: string; onAction: () => void };

type Props<T> = {
  rows: T[];
  rowKey: (row: T) => string;
  /** Always-visible columns frozen on the left, before the divider. */
  pinned: SheetColumn<T>[];
  /** Scrolling columns; visibility and order are set in Customize. */
  columns: SheetColumn<T>[];
  filters?: ReactNode;
  selection?: Selection<T>;
  onRowClick?: (row: T) => void;
  isActive?: (row: T) => boolean;
  /** Draws a heavier top border on this row (e.g. the first line of a new bill). */
  groupStart?: (row: T, index: number, page: T[]) => boolean;
  /** True when this row continues the group of the row above; the rule between them is the faintest. */
  continues?: (row: T) => boolean;
  noun: [string, string];
  exportName: string;
  /** Hides the toolbar's Export button (layout E bills export from the page header instead). */
  hideExport?: boolean;
  /** Weight of the Total row (medium by default). */
  totalWeight?: number;
  /** Toolbar controls just left of Customize (layout E puts its By bill / By invoice switch here). */
  toolbarBeforeCustomize?: ReactNode;
  /** Extra toolbar controls after Customize (layout E puts its Export menu here). */
  toolbarEnd?: ReactNode;
  /** `drawer` (layout E): Customize opens as a right sidebar instead of the centred dialog. */
  customizeAs?: 'dialog' | 'drawer';
  /** No Customize button: the columns are fixed. */
  hideCustomize?: boolean;
  /** No Total row (tables without money columns). */
  hideTotal?: boolean;
  /** Shown when no rows match: plain text, or a full empty state (layout E). */
  emptyText: ReactNode;
  /** Data is on its way: the header stays and skeleton rows stand in for the page. */
  loading?: boolean;
  /** Rows just changed by an action (e.g. approved): they glow softly once, then settle. */
  flashKeys?: ReadonlySet<string>;
  /** Row date (YYYY-MM-DD): a thin date row heads each run of rows on the same date. */
  dateOf?: (row: T) => string;
  /** Group the date rows by day (default) or by week. */
  groupBy?: 'day' | 'week';
  /** Filled with a function that returns the table as shown, for the page header's Export. */
  exportRef?: { current: (() => SheetExport) | null };
};

/** Skeleton bar widths, cycled across cells so the placeholder reads like real text. */
const SKELETON_WIDTHS = ['72%', '56%', '84%', '64%', '48%'];

const CHECK_W = 48;
/** Cell side padding: the shared table token (16px a side, 32px between columns). */
/** Column gutter: wider than the shared table gutter, so columns breathe (36px a side). */
const CELL_PX = 4.5;
/** The checkbox column: the box sits 32px before the next column's text, like any other column gap
 * (its own 6px inset + 10px here + the next cell's 16px). */
const checkSx = { width: 'auto', '&.MuiTableCell-paddingCheckbox': { pl: '12px', pr: '14px' } } as const;

/** Header text, plus its tag when the column has one. */
function headLabel<T>(c: SheetColumn<T>): ReactNode {
  if (c.hideLabel) return null;
  if (c.onSort) {
    return (
      <ButtonBase
        onClick={c.onSort}
        disableRipple
        aria-label={`Sort by ${c.label}, ${c.sortDir === 'asc' ? 'oldest' : 'newest'} first`}
        sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, font: 'inherit', color: 'inherit', borderRadius: '4px' }}
      >
        {headerCase(c.label)}
        <SwapVertRounded sx={{ fontSize: 16 }} />
      </ButtonBase>
    );
  }
  if (!c.tag && !c.info) return headerCase(c.label);
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, whiteSpace: 'nowrap' }}>
      {headerCase(c.label)}
      {c.tag && <StatusChip tone="neutral" label={c.tag} />}
      {c.info && <InfoTip text={c.info} label={c.label} />}
    </Box>
  );
}
const baseHeadSx = {
  bgcolor: colors.surfaceAlt,
  color: colors.ink600,
  fontWeight: 500,
  fontSize: 12,
  py: 1.25,
  px: 2,
  borderBottom: `1px solid ${colors.line}`,
  whiteSpace: 'nowrap' as const,
};
const baseCellSx = {
  py: 1.5,
  px: 2,
  fontSize: 13,
  borderBottom: `1px solid ${colors.lineSoft}`,
  whiteSpace: 'nowrap' as const,
};
const numSx = { fontVariantNumeric: 'tabular-nums' as const };

/** Date row label: Today, Yesterday, a weekday with its date within the last week, else the full date. */
function dayLabel(date: string): string {
  const at = (d: string) => new Date(`${d}T00:00:00`);
  const days = Math.round((at(todayIso()).getTime() - at(date).getTime()) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days > 1 && days < 7) return at(date).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
  return at(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** The Sunday that starts the week of a date (YYYY-MM-DD). */
function weekStart(date: string): string {
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() - d.getDay());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Group row label: the seven days the group covers, e.g. "Jun 28 – Jul 4, 2026" or "Jul 5 – 11, 2026". */
function weekLabel(start: string): string {
  const from = new Date(`${start}T00:00:00`);
  const to = new Date(from);
  to.setDate(to.getDate() + 6);
  const md = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  if (from.getFullYear() !== to.getFullYear()) return `${md(from)}, ${from.getFullYear()} – ${md(to)}, ${to.getFullYear()}`;
  const end = from.getMonth() === to.getMonth() ? String(to.getDate()) : md(to);
  return `${md(from)} – ${end}, ${to.getFullYear()}`;
}

const fmt = <T,>(c: SheetColumn<T>, row: T): ReactNode => {
  if (c.render) return c.render(row);
  const v = c.value(row);
  if (v === undefined || v === '') return '—';
  return c.money ? formatMoney(Number(v)) : String(v);
};

/**
 * Layout C sheet: identifiers frozen on the left behind a divider, everything else scrolls
 * sideways. Columns can be added, dropped and reordered in Customize; money columns total
 * in a sticky footer.
 */
export function SheetTable<T>({
  rows,
  totalWeight = 500,
  rowKey,
  pinned,
  columns,
  filters,
  selection,
  onRowClick,
  isActive,
  groupStart,
  continues,
  noun,
  exportName,
  hideExport = false,
  toolbarBeforeCustomize,
  toolbarEnd,
  customizeAs = 'dialog',
  hideCustomize = false,
  hideTotal = false,
  emptyText,
  loading = false,
  flashKeys,
  dateOf,
  groupBy = 'day',
  exportRef,
}: Props<T>) {
  // Layout D: 24px cell gutters, one #E6E6E7 row stroke and a single header style (SoT §9).
  const polished = usePolish();
  const headSx = { ...(polished ? tableHeadSx : baseHeadSx), px: CELL_PX };
  const cellSx = { ...(polished ? tableCellSx : baseCellSx), px: CELL_PX };
  const headBg = polished ? colors.paper : colors.surfaceAlt;
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [visibleIds, setVisibleIds] = useState(() => columns.filter((c) => c.defaultVisible !== false).map((c) => c.id));
  const [order, setOrder] = useState(() => columns.map((c) => c.id));
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(15);
  const [scrolled, setScrolled] = useState(false);

  const byId = useMemo(() => new Map(columns.map((c) => [c.id, c])), [columns]);
  // Columns that appear later (e.g. a fee that becomes non-zero) join at the end. Under the design-audit
  // theme (layouts D/E, where the period filter can start the table empty) they slot in at their natural place.
  const fullOrder = polished
    ? columns.reduce<string[]>(
        (acc, c, i) => {
          if (acc.includes(c.id)) return acc;
          const prev = columns.slice(0, i).reverse().find((p) => acc.includes(p.id));
          const at = prev ? acc.indexOf(prev.id) + 1 : 0;
          return [...acc.slice(0, at), c.id, ...acc.slice(at)];
        },
        order.filter((id) => byId.has(id)),
      )
    : [...order.filter((id) => byId.has(id)), ...columns.map((c) => c.id).filter((id) => !order.includes(id))];
  const shown = fullOrder.filter((id) => visibleIds.includes(id) || !order.includes(id)).map((id) => byId.get(id)!);

  const pageCount = Math.max(1, Math.ceil(rows.length / rowsPerPage));
  const safePage = Math.min(page, pageCount - 1);
  const start = safePage * rowsPerPage;
  const pageRows = rows.slice(start, start + rowsPerPage);

  const selectable = selection ? pageRows.filter(selection.canSelect) : [];
  const allSelected = selectable.length > 0 && selectable.every(selection!.isSelected);
  const someSelected = selectable.some((r) => selection!.isSelected(r));
  /** Every selectable row across all pages, and how many of them are selected (for the select-all bar). */
  const allSelectable = selection ? rows.filter(selection.canSelect) : [];
  const selectedEverywhere = selection ? allSelectable.filter(selection.isSelected).length : 0;
  const showSelectAllBar = !!selection?.onSelectRows && allSelected && allSelectable.length > selectable.length;
  const scopedNoun = (n: number) => [selection?.scopeWord, n === 1 ? noun[0] : noun[1]].filter(Boolean).join(' ');
  // The page shows the notice beside its bulk action bar; the latest selection callbacks are read through a ref.
  const selectionRef = useRef(selection);
  selectionRef.current = selection;
  const everyIdle = selectedEverywhere < allSelectable.length;
  useEffect(() => {
    const s = selectionRef.current;
    if (!s?.onSelectAllNotice) return;
    // Only while more can be selected; once everything is, the note goes away.
    if (!showSelectAllBar || !everyIdle) {
      s.onSelectAllNotice(null);
      return;
    }
    s.onSelectAllNotice({ message: '', action: `Select all ${allSelectable.length.toLocaleString()}`, onAction: () => selectionRef.current?.onSelectRows?.(allSelectable) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showSelectAllBar, everyIdle, selectable.length, allSelectable.length]);
  // Leaving the table (another tab or franchise) takes the notice away.
  useEffect(() => () => selectionRef.current?.onSelectAllNotice?.(null), []);

  const totals = new Map<string, number>();
  for (const c of [...pinned, ...shown]) if (c.money && !c.noTotal) totals.set(c.id, round2(rows.reduce((s, r) => s + Number(c.value(r) ?? 0), 0)));

  const isEmpty = rows.length === 0 && !loading;
  const colCount = (selection ? 1 : 0) + pinned.length + shown.length;

  // Frozen offsets: checkbox, then each pinned column at its fixed width. The browser can still
  // widen a cell (checkbox padding, long ids), so the real offsets are read back from the header;
  // otherwise the frozen columns shift sideways as the table scrolls.
  const estimated: number[] = [];
  let acc = selection ? CHECK_W : 0;
  for (const c of pinned) {
    estimated.push(acc);
    acc += c.width ?? 140;
  }
  const headRowRef = useRef<HTMLTableRowElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  // A flashed row (e.g. a bill just edited): open its page and scroll it into view.
  const flashSig = flashKeys?.size ? [...flashKeys].join('|') : '';
  useEffect(() => {
    if (!flashSig || !flashKeys) return;
    const idx = rows.findIndex((r) => flashKeys.has(rowKey(r)));
    if (idx < 0) return;
    setPage(Math.floor(idx / rowsPerPage));
    requestAnimationFrame(() => scrollRef.current?.querySelector('[data-flash="true"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flashSig]);
  const [bar, setBar] = useState({ pinEnd: 0, view: 0, content: 0 });
  const [measured, setMeasured] = useState<number[] | null>(null);
  const pinKey = pinned.map((c) => c.id).join('|');
  useLayoutEffect(() => {
    const row = headRowRef.current;
    if (!row) return;
    const measure = () => {
      // Sum real widths (a sticky cell's own position moves with the scroll, so it can't be used).
      const cells = [...row.children] as HTMLElement[];
      const next: number[] = [];
      let x = selection ? (cells[0]?.getBoundingClientRect().width ?? CHECK_W) : 0;
      pinned.forEach((_, i) => {
        next.push(x);
        x += cells[(selection ? 1 : 0) + i]?.getBoundingClientRect().width ?? 0;
      });
      setMeasured((prev) => (prev && prev.length === next.length && prev.every((v, i) => v === next[i]) ? prev : next));
      // Geometry for the scrollbar that runs under the scrolling columns only.
      const box = scrollRef.current;
      if (box) {
        const g = { pinEnd: Math.round(x), view: box.clientWidth, content: box.scrollWidth };
        setBar((prev) => (prev.pinEnd === g.pinEnd && prev.view === g.view && prev.content === g.content ? prev : g));
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(row);
    for (const el of row.children) ro.observe(el);
    if (scrollRef.current) ro.observe(scrollRef.current);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinKey, !!selection, rows.length === 0]);
  const lefts = measured ?? estimated;
  // Every column hugs its content above a minimum width, so the gap between columns is the same cell padding
  // everywhere. When the columns overflow, the table scrolls with those even gaps; when they fit, the spare width
  // spreads across them. Name columns (Customer / Payee) cap at a width and cut long names off with "…".
  const MIN_COL = 96;
  const NAME_MAX = 270;
  const isName = (c: SheetColumn<T>) => c.id === 'customer' || c.id === 'payee';
  const maxOf = (c: SheetColumn<T>) => c.fixedWidth ?? (isName(c) ? NAME_MAX : 310);
  const fitSx = (c: SheetColumn<T>) =>
    c.fixedWidth
      ? { width: c.fixedWidth, minWidth: c.fixedWidth, maxWidth: c.fixedWidth }
      : { width: 'auto', minWidth: c.hideLabel ? 0 : MIN_COL };
  /** A right-pinned column: sticky on the right edge, on its own background (no divider line). */
  const rightSx = (c: SheetColumn<T>, layer: 'head' | 'body' | 'foot') =>
    c.pinRight
      ? {
          position: 'sticky' as const,
          right: 0,
          zIndex: layer === 'body' ? 1 : 3,
          bgcolor: layer === 'head' ? headBg : colors.paper,
          // Hug the right edge: a tight gutter, the action button flush right.
          width: '1%',
          minWidth: 0,
          pl: 1,
          pr: 1.5,
          textAlign: 'right' as const,
        }
      : {};
  const rightPin = (c: SheetColumn<T>) => (c.pinRight ? 'pin' : undefined);
  const pinSx = (i: number, layer: 'head' | 'body' | 'foot') => ({
    position: 'sticky' as const,
    left: i < 0 ? 0 : lefts[i],
    zIndex: layer === 'body' ? 1 : 3,
    bgcolor: layer === 'head' ? headBg : colors.paper,
    // A frozen column hugs its widest content (offsets are measured), unless it sets a fixed width.
    ...(i >= 0 && (pinned[i].width ? { width: pinned[i].width, minWidth: pinned[i].width, maxWidth: pinned[i].width } : { width: '1%', whiteSpace: 'nowrap' as const })),
    ...(i === pinned.length - 1 && {
      borderRight: `1px solid ${colors.line}`,
      boxShadow: scrolled ? '6px 0 8px -6px rgba(16, 24, 40, 0.16)' : 'none',
      transition: 'box-shadow 150ms ease',
    }),
  });

  if (exportRef)
    exportRef.current = () => {
      const cols = [...pinned, ...shown];
      return {
        headers: cols.map((c) => (c.tag ? `${c.label} (${c.tag})` : c.label)),
        money: cols.map((c) => !!c.money),
        rows: rows.map((r) => cols.map((c) => c.value(r) ?? '')),
        totals: cols.map((c, i) => (i === 0 ? 'Total' : (totals.get(c.id) ?? null))),
      };
    };

  const exportCsv = () => {
    const cols = [...pinned, ...shown];
    downloadCsv(exportName, toCsv(cols.map((c) => c.label), rows.map((r) => cols.map((c) => c.value(r) ?? ''))));
  };

  // Two cell styles only: medium and dark (`strong`, or weight 500+), or regular and light.
  const cellFor = (c: SheetColumn<T>) => {
    const medium = (c.weight ?? (c.strong ? 500 : 400)) >= 500;
    return {
      align: c.money ? ('right' as const) : ('left' as const),
      sx: { ...(c.money && numSx), color: medium ? colors.ink : colors.ink600, fontWeight: medium ? 500 : 400 },
    };
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, px: `${layout.contentPadding}px` }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', py: 1.25, borderBottom: `1px solid ${colors.line}`, flexShrink: 0 }}>
        {filters}
        <Box sx={{ flex: 1 }} />
        {toolbarBeforeCustomize}
        {!hideCustomize && (
        <Tooltip title="Columns">
          {customizeAs === 'drawer' ? (
            // Layout E: the Signal prototypes' Customize button (2×2 grid icon, white outlined).
            <Button variant="outlined" startIcon={<GridViewOutlined />} onClick={() => setCustomizeOpen(true)} sx={outlineButtonE}>
              Customize
            </Button>
          ) : (
            <Button variant="outlined" color="secondary" size="small" startIcon={<ViewColumnOutlined />} onClick={() => setCustomizeOpen(true)}>
              Customize
            </Button>
          )}
        </Tooltip>
        )}
        {toolbarEnd}
        {!hideExport && (
          <Tooltip title="Export CSV">
            <Button variant="outlined" color="secondary" size="small" startIcon={<FileDownloadOutlined />} onClick={exportCsv}>
              Export
            </Button>
          </Tooltip>
        )}
      </Box>

      {/* Select-all bar: the page's rows are selected; offer every matching row, then a way to clear. */}
      {showSelectAllBar && selection && !selection.onSelectAllNotice && (
        <Box role="status" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 1, mx: { xs: 2, md: 0 }, mb: 1.5, px: 2, py: 1, borderRadius: '8px', bgcolor: colors.surface, fontSize: 13, color: colors.ink800 }}>
          {selectedEverywhere < allSelectable.length ? (
            <>
              <span>All {selectable.length.toLocaleString()} {scopedNoun(selectable.length)} on this page are selected.</span>
              <ButtonBase onClick={() => selection.onSelectRows?.(allSelectable)} sx={{ fontFamily: 'inherit', fontSize: 13, fontWeight: 600, color: colors.greenText, borderRadius: '4px', '&:hover': { textDecoration: 'underline' } }}>
                Select all {allSelectable.length.toLocaleString()} {scopedNoun(allSelectable.length)}
              </ButtonBase>
            </>
          ) : (
            <>
              <span>All {allSelectable.length.toLocaleString()} {scopedNoun(allSelectable.length)} are selected.</span>
              <ButtonBase onClick={() => selection.onClearAll?.()} sx={{ fontFamily: 'inherit', fontSize: 13, fontWeight: 600, color: colors.greenText, borderRadius: '4px', '&:hover': { textDecoration: 'underline' } }}>
                Clear selection
              </ButtonBase>
            </>
          )}
        </Box>
      )}

      {/* The table scrolls vertically here; sideways scrolling is driven by the bar below the
          scrolling columns, so the frozen columns never sit over a scrollbar. */}
      <Box
        ref={scrollRef}
        sx={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', minHeight: 0 }}
        onScroll={(e) => {
          const left = e.currentTarget.scrollLeft;
          setScrolled(left > 0);
          if (barRef.current && barRef.current.scrollLeft !== left) barRef.current.scrollLeft = left;
        }}
        onWheel={(e) => {
          // Trackpad / shift-wheel sideways scroll still works over the table.
          const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
          if (dx && Math.abs(dx) >= Math.abs(e.shiftKey ? 0 : e.deltaY)) e.currentTarget.scrollLeft += dx;
        }}
      >
        {(
          // Fills the scroll area (height acts as a minimum on tables), so the totals row sits at the bottom
          // even with one row; with many rows the table grows and the totals stick to the bottom edge.
          <Table stickyHeader size="small" sx={{ width: 'max-content', minWidth: '100%', height: '100%', borderCollapse: 'separate' }}>
            <TableHead>
              <TableRow ref={headRowRef}>
                {selection && (
                  <TableCell padding="checkbox" sx={{ ...headSx, ...pinSx(-1, 'head'), ...checkSx }}>
                    <Tooltip title={selection.hint}>
                      <span>
                        <TableCheckbox
                          indeterminate={someSelected && !allSelected}
                          checked={allSelected}
                          disabled={!selectable.length}
                          onChange={() => selection.onToggleAll(selectable)}
                        />
                      </span>
                    </Tooltip>
                  </TableCell>
                )}
                {pinned.map((c, i) => (
                  <TableCell key={c.id} align={c.money ? 'right' : 'left'} sx={{ ...headSx, textAlign: c.money ? 'right' : 'left', ...pinSx(i, 'head') }}>
                    {headLabel(c)}
                  </TableCell>
                ))}
                {shown.map((c) => (
                  <TableCell key={c.id} align={c.money ? 'right' : 'left'} className={rightPin(c)} sx={{ ...headSx, textAlign: c.money ? 'right' : 'left', ...fitSx(c), ...rightSx(c, 'head') }}>
                    {headLabel(c)}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody key={loading ? 'loading' : pageRows.map(rowKey).join('|')}>
              {loading &&
                Array.from({ length: Math.min(rowsPerPage, 8) }, (_, idx) => (
                  <TableRow key={`skeleton-${idx}`} aria-hidden>
                    {selection && <TableCell padding="checkbox" className="pin" sx={{ ...cellSx, ...pinSx(-1, 'body'), ...checkSx }} />}
                    {pinned.map((c, i) => (
                      <TableCell key={c.id} className="pin" sx={{ ...cellSx, ...pinSx(i, 'body') }}>
                        <Skeleton animation="wave" variant="text" width={SKELETON_WIDTHS[(idx + i) % SKELETON_WIDTHS.length]} sx={{ fontSize: 13 }} />
                      </TableCell>
                    ))}
                    {shown.map((c, i) => (
                      <TableCell key={c.id} className={rightPin(c)} sx={{ ...cellSx, ...fitSx(c), ...rightSx(c, 'body') }}>
                        <Skeleton
                          animation="wave"
                          variant="text"
                          width={SKELETON_WIDTHS[(idx + i + pinned.length) % SKELETON_WIDTHS.length]}
                          sx={{ fontSize: 13, ml: c.money ? 'auto' : 0 }}
                        />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              {!loading && pageRows.map((r, idx) => {
                const selected = selection?.isSelected(r) ?? false;
                const active = isActive?.(r) ?? false;
                // A group ends where the next row starts one: that boundary takes the full-strength stroke.
                const endRule = idx + 1 < pageRows.length && !!groupStart?.(pageRows[idx + 1], idx + 1, pageRows);
                const innerRule = idx + 1 < pageRows.length && !!continues?.(pageRows[idx + 1]);
                const groupOf = (row: T) => {
                  const d = dateOf?.(row);
                  return d && groupBy === 'week' ? weekStart(d) : d;
                };
                const day = groupOf(r);
                const newDay = !!day && (idx === 0 || groupOf(pageRows[idx - 1]) !== day);
                const pinSpan = (selection ? 1 : 0) + pinned.length;
                const dayCellSx = { py: 0.25, px: cellSx.px, height: 24, bgcolor: colors.rowHover, borderBottom: `1px solid ${colors.line}`, fontSize: 12, lineHeight: '18px', fontWeight: 400, color: colors.ink600 };
                return (
                  <Fragment key={rowKey(r)}>
                  {newDay && (
                    <TableRow aria-hidden>
                      {/* The label starts where the row checkboxes do. */}
                      <TableCell colSpan={pinSpan} sx={{ ...dayCellSx, ...(selection && { pl: 2 }), position: 'sticky', left: 0, zIndex: 1 }}>
                        {groupBy === 'week' ? weekLabel(day) : dayLabel(day)}
                      </TableCell>
                      {shown.length > 0 && <TableCell colSpan={shown.length} sx={dayCellSx} />}
                    </TableRow>
                  )}
                  <TableRow
                    hover
                    selected={selected || active}
                    data-flash={flashKeys?.has(rowKey(r)) || undefined}
                    onClick={() => onRowClick?.(r)}
                    sx={{
                      cursor: onRowClick ? 'pointer' : 'default',
                      // Frozen cells fade with the row; a row an action just changed glows once.
                      '& > td.pin': { transition: transition(['background-color'], 100) },
                      '& > td': {
                        // Group edges take a firm stroke; inside a group the rule is faint and skips the
                        // checkbox and grouping column, so the group reads as one block with nested rows.
                        ...(endRule ? { borderBottomColor: colors.ink400 } : innerRule ? { borderBottomColor: colors.lineFaint } : {}),
                        // A row an action just changed glows once.
                        ...(flashKeys?.has(rowKey(r)) && { animation: `rowFlash 700ms ${motion.ease}` }),
                      },
                      ...(innerRule && { [`& > td:nth-of-type(-n+${selection ? 2 : 1})`]: { borderBottomColor: 'transparent' } }),
                      // Frozen cells carry their own background, so they follow the row state.
                      '&:hover > td.pin': { bgcolor: colors.rowHover },
                      '&.Mui-selected, &.Mui-selected:hover': { bgcolor: colors.greenSoft },
                      // Selected row, three steps of green: the row (lightest), its pills (stronger), their text (strongest).
                      '&.Mui-selected .row-pill, &.Mui-selected .row-pill:hover': { bgcolor: 'rgba(45, 165, 81, 0.18)', color: colors.greenText },
                      // greenSoft is translucent: paint it over white so scrolled cells don't show through frozen ones.
                      '&.Mui-selected > td.pin': { background: `linear-gradient(${colors.greenSoft}, ${colors.greenSoft}) ${colors.paper}` },
                    }}
                  >
                    {selection && (
                      <TableCell padding="checkbox" className="pin" sx={{ ...cellSx, ...pinSx(-1, 'body'), ...checkSx }} onClick={(e) => e.stopPropagation()}>
                        {/* A row that can't be selected says why on hover. */}
                        <Tooltip title={!selection.canSelect(r) ? (selection.disabledReason?.(r) ?? '') : ''} placement="right">
                          <span>
                            <TableCheckbox checked={selected} disabled={!selection.canSelect(r)} onChange={() => selection.onToggle(r)} />
                          </span>
                        </Tooltip>
                      </TableCell>
                    )}
                    {pinned.map((c, i) => {
                      const p = cellFor(c);
                      return (
                        <TableCell
                          key={c.id}
                          className="pin"
                          align={p.align}
                          sx={{ ...cellSx, ...p.sx, ...pinSx(i, 'body'), overflow: 'hidden', textOverflow: 'ellipsis' }}
                        >
                          {fmt(c, r)}
                        </TableCell>
                      );
                    })}
                    {shown.map((c) => {
                      const p = cellFor(c);
                      return (
                        <TableCell key={c.id} align={p.align} className={rightPin(c)} sx={{ ...cellSx, ...p.sx, ...fitSx(c), maxWidth: maxOf(c), overflow: 'hidden', textOverflow: 'ellipsis', ...rightSx(c, 'body') }}>
                          {fmt(c, r)}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                  </Fragment>
                );
              })}
              {/* Nothing to show: the header stays and the empty state fills the rest, centred in the visible width. */}
              {isEmpty && (
                <TableRow sx={{ height: '100%' }}>
                  <TableCell colSpan={colCount} sx={{ p: 0, borderBottom: 'none', verticalAlign: 'middle' }}>
                    <Box
                      sx={{
                        position: 'sticky',
                        left: 0,
                        width: bar.view || '100%',
                        display: 'flex',
                        justifyContent: 'center',
                        alignItems: 'center',
                        textAlign: 'center',
                        py: 4,
                        animation: `fadeIn ${motion.base}ms ${motion.ease}`,
                      }}
                    >
                      {typeof emptyText === 'string' ? <Typography sx={{ color: colors.ink600, fontSize: 13 }}>{emptyText}</Typography> : emptyText}
                    </Box>
                  </TableCell>
                </TableRow>
              )}
              {/* Spacer: soaks up the spare height so rows keep their size; frozen cells keep their divider. */}
              {!isEmpty && <TableRow aria-hidden sx={{ height: '100%', '& > td': { p: 0, borderBottom: 'none' } }}>
                {selection && <TableCell padding="none" className="pin" sx={pinSx(-1, 'body')} />}
                {pinned.map((c, i) => (
                  <TableCell key={c.id} className="pin" sx={pinSx(i, 'body')} />
                ))}
                {shown.map((c) => (
                  <TableCell key={c.id} className={rightPin(c)} sx={rightSx(c, 'body')} />
                ))}
              </TableRow>}
            </TableBody>
            {/* The footer itself sticks too: sticky cells alone don't pin to the bottom in Chrome. */}
            {!isEmpty && !hideTotal && <TableFooter sx={{ position: 'sticky', bottom: 0, zIndex: 3 }}>
              <TableRow
                sx={{
                  '& > td': {
                    position: 'sticky',
                    bottom: 0,
                    zIndex: 2,
                    bgcolor: colors.paper,
                    borderTop: `1px solid ${colors.line}`,
                    borderBottom: 'none',
                    fontSize: 13,
                    color: colors.ink,
                    py: polished ? 1.5 : 1.25,
                    px: CELL_PX,
                    whiteSpace: 'nowrap',
                  },
                  // Frozen totals sit above the scrolling ones.
                  '& > td.pin': { zIndex: 4 },
                }}
              >
                {selection && <TableCell padding="checkbox" className="pin" sx={{ ...pinSx(-1, 'foot'), ...checkSx }} />}
                {pinned.map((c, i) => (
                  <TableCell key={c.id} className="pin" align={totals.has(c.id) ? 'right' : 'left'} sx={{ ...pinSx(i, 'foot'), ...numSx, fontWeight: totalWeight }}>
                    {totals.has(c.id) ? (loading ? <Skeleton animation="wave" variant="text" width={64} sx={{ ml: 'auto' }} /> : formatMoney(totals.get(c.id)!)) : i === 0 ? 'Total' : ''}
                  </TableCell>
                ))}
                {shown.map((c) => (
                  <TableCell key={c.id} align={c.money ? 'right' : 'left'} className={rightPin(c)} sx={{ ...numSx, fontWeight: totalWeight, ...rightSx(c, 'foot') }}>
                    {totals.has(c.id) ? (loading ? <Skeleton animation="wave" variant="text" width={64} sx={{ ml: 'auto' }} /> : formatMoney(totals.get(c.id)!)) : ''}
                  </TableCell>
                ))}
              </TableRow>
            </TableFooter>}
          </Table>
        )}
      </Box>
      {bar.content > bar.view + 1 && (
        <Box
          ref={barRef}
          onScroll={(e) => {
            const left = e.currentTarget.scrollLeft;
            if (scrollRef.current && scrollRef.current.scrollLeft !== left) scrollRef.current.scrollLeft = left;
          }}
          sx={{ ml: `${bar.pinEnd}px`, width: bar.view - bar.pinEnd, overflowX: 'auto', overflowY: 'hidden', flexShrink: 0 }}
        >
          <Box sx={{ width: bar.content - bar.pinEnd, height: '1px' }} />
        </Box>
      )}

      <ColumnCustomizationDialog
        variant={customizeAs}
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        columns={columns.map((c) => ({ id: c.id, label: c.label, defaultVisible: c.defaultVisible !== false }))}
        visibleIds={visibleIds.filter((id) => byId.has(id))}
        order={fullOrder}
        onApply={({ visibleIds: v, order: o }) => {
          // An empty list is allowed (layout E's Hide all Columns); the pinned columns still show.
          setVisibleIds(v);
          setOrder(o);
        }}
      />

      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          py: 1.25,
          borderTop: `1px solid ${colors.line}`,
          flexShrink: 0,
          bgcolor: colors.paper,
        }}
      >
        <TablePager
          count={rows.length}
          page={safePage}
          rowsPerPage={rowsPerPage}
          options={[10, 15, 25, 50]}
          onPage={setPage}
          onRowsPerPage={(n) => {
            setRowsPerPage(n);
            setPage(0);
          }}
        />
      </Box>
    </Box>
  );
}
