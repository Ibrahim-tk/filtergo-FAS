import { useEffect, useRef, useState, type ReactNode } from 'react';
import { headerCase } from '../../utils/headerCase';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import SwapVertRounded from '@mui/icons-material/SwapVertRounded';
import Skeleton from '@mui/material/Skeleton';
import { InfoTip } from '../fas/FranchiseDetailHeader';
import { colors } from '../../theme/tokens';
import { sg, sgSize } from './signalTokens';

export type SignalColumn<T> = {
  id: string;
  label: string;
  render: (row: T) => ReactNode;
  /** Plain-English line behind a small info icon in the header. */
  info?: string;
  /** Shown in the total row. */
  total?: ReactNode;
  minWidth?: number;
  /** Longer text is cut short with an ellipsis (the full text shows on hover). */
  maxWidth?: number;
  /** The grey column (the last one when no column sets it). */
  shaded?: boolean;
  /** Medium and dark; every other column is regular and light. */
  strong?: boolean;
  /** A fixed-width column with no padding (e.g. the outline column of +/− buttons); the total label skips it. */
  flushWidth?: number;
  /** Right-aligned (money), header and total included. */
  numeric?: boolean;
  /** Sortable column (as in the Home Office tables): the current direction, and the header click that flips it. */
  sortDir?: 'asc' | 'desc';
  onSort?: () => void;
};

const cell = {
  height: 33,
  px: '8px',
  py: '4px',
  fontSize: 13,
  lineHeight: '20px',
  fontWeight: 400,
  textAlign: 'left',
  whiteSpace: 'nowrap',
  fontVariantNumeric: 'tabular-nums',
  borderBottom: `1px solid ${sg.line}`,
  borderRight: `1px solid ${sg.line}`,
  '&:last-of-type': { borderRight: 'none' },
} as const;

/**
 * Signal data table: grey header row, a grey column (the last, or the one marked `shaded`) with dark text, grey text on white in between,
 * and a grey bold total row (for every row, not just the page). Paged under the table: rows per page, "1–100 of 1,336", then previous / next.
 */
export function SignalTable<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  isActive,
  isTinted,
  totalLabel = 'Total',
  empty,
  loading = false,
  skeletonRows = 10,
  pageSize = 100,
  resetKey,
}: {
  columns: SignalColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  isActive?: (row: T) => boolean;
  /** Rows on a very light grey (e.g. line items grouped under an invoice). */
  isTinted?: (row: T) => boolean;
  totalLabel?: string;
  empty?: ReactNode;
  /** Data on its way: shimmering bars stand in for the rows and the total. */
  loading?: boolean;
  skeletonRows?: number;
  /** Rows per page to start with. */
  pageSize?: number;
  /** When set, the lazy-loaded rows go back to the first batch only when this changes (not on every new rows list). */
  resetKey?: unknown;
}) {
  const widths = ['70%', '55%', '85%', '62%', '48%'];
  // Lazy loading: the first batch shows, and the next one loads as the bottom of the table scrolls into view.
  const [shownCount, setShownCount] = useState(pageSize);
  const resetOn = resetKey === undefined ? rows : resetKey;
  const [seen, setSeen] = useState(resetOn);
  if (seen !== resetOn) {
    setSeen(resetOn);
    setShownCount(pageSize);
  }
  const pageRows = rows.slice(0, shownCount);
  const more = rows.length > shownCount;
  const sentinel = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !more) return;
    let timer: number | undefined;
    // When the loading rows come near the screen, the next batch arrives after a short wait; this keeps going to the end.
    const check = () => {
      if (timer !== undefined) return;
      if (el.getBoundingClientRect().top < window.innerHeight + 200) timer = window.setTimeout(() => setShownCount((n) => n + pageSize), 500);
    };
    check();
    window.addEventListener('scroll', check, { capture: true, passive: true });
    window.addEventListener('resize', check);
    return () => {
      window.removeEventListener('scroll', check, { capture: true });
      window.removeEventListener('resize', check);
      window.clearTimeout(timer);
    };
  }, [more, pageSize, shownCount]);
  // Overlay scroll bar: a short thumb between the header row and the total, sized to the visible share of the rows.
  // It is moved straight on the element (no React state), so scrolling never re-renders the rows.
  const scroller = useRef<HTMLElement | null>(null);
  const thumbEl = useRef<HTMLElement | null>(null);
  const syncThumb = () => {
    const el = scroller.current;
    const th = thumbEl.current;
    if (!el || !th) return;
    if (el.scrollHeight <= el.clientHeight + 1) {
      th.style.display = 'none';
      return;
    }
    const track = el.clientHeight - 36 - 34 - 8; // between the header row and the total row
    const height = Math.max(24, Math.min(56, (el.clientHeight / el.scrollHeight) * track));
    const top = (el.scrollTop / (el.scrollHeight - el.clientHeight)) * (track - height) + 4;
    th.style.display = 'block';
    th.style.height = `${height}px`;
    th.style.transform = `translateY(${top}px)`;
  };
  useEffect(() => {
    syncThumb();
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(syncThumb);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageRows.length, loading]);

  const anyShaded = columns.some((c) => c.shaded);
  const isShaded = (c: SignalColumn<T>, i: number) => (anyShaded ? !!c.shaded : i === columns.length - 1);
  const skeletonRow = (i: number) => (
    <Box
      component="tr"
      key={`skeleton-${i}`}
      ref={i === 0 ? sentinel : undefined}
      aria-hidden
      sx={{ '& > td': { bgcolor: sg.paper }, '& > td[data-shaded]': { bgcolor: sg.tile } }}
    >
      {columns.map((c, j) => (
        <Box component="td" key={c.id} data-shaded={isShaded(c, j) || undefined} sx={{ ...cell, ...(c.flushWidth && { width: '1px', p: 0 }) }}>
          {!c.flushWidth && <Skeleton animation="wave" variant="rounded" width={widths[(i + j) % widths.length]} height={12} sx={{ borderRadius: '4px', minWidth: 40 }} />}
        </Box>
      ))}
    </Box>
  );
  return (
    // Fills the height its parent gives it (flex column): a spacer row soaks up the spare height, so a short
    // or empty table still runs to the bottom.
    // Scrolls inside itself, no taller than the screen under the header, so the header row and the total stay in view.
    // The native scrollbar is hidden (it took width from the last column); a thin, short bar floats over the rows instead.
    <Box sx={{ position: 'relative', flex: 1, display: 'flex', flexDirection: 'column', minHeight: { xs: 400, md: 240 }, maxHeight: { xs: `calc(100dvh - ${sgSize.headerHeight + 24}px)`, md: 'none' } }}>
    <Box ref={scroller} onScroll={syncThumb} sx={{ overscrollBehavior: 'contain', border: `1px solid ${sg.line}`, overflow: 'auto', fontFamily: 'Inter, sans-serif', scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' }, flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <Box component="table" sx={{ width: '100%', minWidth: 'max-content', borderCollapse: 'separate', borderSpacing: 0, flex: '1 0 auto' }}>
        <Box component="thead" sx={{ position: 'sticky', top: 0, zIndex: 2 }}>
          <Box component="tr">
            {columns.map((c) => (
              <Box
                component="th"
                key={c.id}
                scope="col"
                sx={{ ...cell, height: 36, fontSize: 12, fontWeight: 500, lineHeight: '16px', color: colors.ink700, bgcolor: sg.tile, minWidth: c.minWidth, maxWidth: c.maxWidth, ...(c.numeric && { textAlign: 'right' }), ...(c.flushWidth && { width: '1px', px: 0 }) }}
              >
                <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: '4px', '& svg': { fontSize: 12 } }}>
                  {c.flushWidth ? (
                    <Box component="span" sx={{ display: 'block', width: c.flushWidth }} />
                  ) : c.onSort ? (
                    <ButtonBase
                      onClick={c.onSort}
                      disableRipple
                      aria-label={`Sort by ${c.label}, ${c.sortDir === 'asc' ? 'oldest' : 'newest'} first`}
                      sx={{ display: 'inline-flex', alignItems: 'center', gap: '4px', font: 'inherit', color: 'inherit', borderRadius: '4px', '& svg': { fontSize: '16px !important' } }}
                    >
                      {headerCase(c.label)}
                      <SwapVertRounded />
                    </ButtonBase>
                  ) : (
                    headerCase(c.label)
                  )}
                  {c.info && !c.onSort && <InfoTip text={c.info} label={c.label} />}
                </Box>
              </Box>
            ))}
          </Box>
        </Box>
        <Box component="tbody">
          {loading ? (
            Array.from({ length: skeletonRows }, (_, i) => skeletonRow(i))
          ) : rows.length === 0 && empty ? (
            <Box component="tr" sx={{ height: '100%' }}>
              <Box component="td" colSpan={columns.length} sx={{ p: 0, verticalAlign: 'middle' }}>
                {empty}
              </Box>
            </Box>
          ) : (
            pageRows.map((r) => {
              const active = isActive?.(r);
              const tint = isTinted?.(r) ? sg.tile : sg.paper;
              return (
                <Box
                  component="tr"
                  key={rowKey(r)}
                  onClick={onRowClick ? () => onRowClick(r) : undefined}
                  sx={{
                    cursor: onRowClick ? 'pointer' : 'default',
                    '& > td': { bgcolor: active ? sg.accentSoft : tint },
                    '& > td[data-shaded]': { bgcolor: active ? sg.accentSoft : sg.tile },
                    '&:hover > td:not([data-shaded])': { bgcolor: active ? sg.accentSoft : isTinted?.(r) ? '#EFEFEF' : '#FAFAFA' },
                  }}
                >
                  {columns.map((c, i) => {
                    const content = c.render(r);
                    return (
                      <Box
                        component="td"
                        key={c.id}
                        data-shaded={isShaded(c, i) || undefined}
                        title={c.maxWidth && typeof content === 'string' ? content : undefined}
                        sx={{ ...cell, color: c.strong ? colors.ink : colors.ink600, fontWeight: c.strong ? 500 : 400, ...(c.numeric && { textAlign: 'right' }), ...(c.maxWidth && { maxWidth: c.maxWidth, overflow: 'hidden', textOverflow: 'ellipsis' }), ...(c.flushWidth && { width: '1px', p: 0, position: 'relative' }) }}
                      >
                        {c.flushWidth ? <Box sx={{ width: c.flushWidth, display: 'flex', justifyContent: 'center' }}>{content}</Box> : content}
                      </Box>
                    );
                  })}
                </Box>
              );
            })
          )}
          {/* More to come: shimmering rows, the same height as real ones, under the last row. */}
          {!loading && more && Array.from({ length: 12 }, (_, i) => skeletonRow(i))}
          {/* Spacer: takes the spare height so rows keep their size. */}
          {!loading && rows.length > 0 && !more && (
            <Box component="tr" aria-hidden sx={{ height: '100%' }}>
              <Box component="td" colSpan={columns.length} sx={{ p: 0, border: 'none' }} />
            </Box>
          )}
        </Box>
        {/* The total (for every row, loaded or not) stays pinned to the bottom of the table while it scrolls. */}
        {!loading && rows.length > 0 && (
          <Box component="tfoot" sx={{ position: 'sticky', bottom: 0, zIndex: 2 }}>
            <Box component="tr">
              {columns.map((c, i) => (
                <Box component="td" key={c.id} sx={{ ...cell, bgcolor: sg.tile, color: colors.ink, fontWeight: 500, borderBottom: 'none', borderTop: `1px solid ${sg.line}`, ...(c.numeric && { textAlign: 'right' }) }}>
                  {i === columns.findIndex((x) => !x.flushWidth) ? totalLabel : c.total}
                </Box>
              ))}
            </Box>
          </Box>
        )}
      </Box>
    </Box>
      <Box
        ref={thumbEl}
        aria-hidden
        sx={{ display: 'none', position: 'absolute', right: '3px', top: 37, width: 4, borderRadius: '2px', bgcolor: '#E4E4E7', pointerEvents: 'none', zIndex: 3, willChange: 'transform' }}
      />
    </Box>
  );
}
