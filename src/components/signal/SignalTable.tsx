import { useState, type ReactNode } from 'react';
import Box from '@mui/material/Box';
import Skeleton from '@mui/material/Skeleton';
import { InfoTip } from '../fas/FranchiseDetailHeader';
import { colors } from '../../theme/tokens';
import { sg } from './signalTokens';
import { TablePager } from '../ui/TablePager';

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
  totalLabel = 'Total',
  empty,
  loading = false,
  skeletonRows = 10,
  pageSize = 100,
}: {
  columns: SignalColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  isActive?: (row: T) => boolean;
  totalLabel?: string;
  empty?: ReactNode;
  /** Data on its way: shimmering bars stand in for the rows and the total. */
  loading?: boolean;
  skeletonRows?: number;
  /** Rows per page to start with. */
  pageSize?: number;
}) {
  const widths = ['70%', '55%', '85%', '62%', '48%'];
  const [page, setPage] = useState(0);
  const [perPage, setPerPage] = useState(pageSize);
  // New rows (another date range, franchise, filter or search) start again on the first page.
  const [rowsSeen, setRowsSeen] = useState(rows);
  if (rowsSeen !== rows) {
    setRowsSeen(rows);
    setPage(0);
  }
  const pageCount = Math.max(1, Math.ceil(rows.length / perPage));
  const current = Math.min(page, pageCount - 1);
  const from = current * perPage;
  const pageRows = rows.slice(from, from + perPage);
  const anyShaded = columns.some((c) => c.shaded);
  const isShaded = (c: SignalColumn<T>, i: number) => (anyShaded ? !!c.shaded : i === columns.length - 1);
  const skeletonRow = (i: number) => (
    <Box
      component="tr"
      key={`skeleton-${i}`}
      aria-hidden
      sx={{ '& > td': { bgcolor: sg.paper }, '& > td[data-shaded]': { bgcolor: sg.tile } }}
    >
      {columns.map((c, j) => (
        <Box component="td" key={c.id} data-shaded={isShaded(c, j) || undefined} sx={cell}>
          <Skeleton animation="wave" variant="rounded" width={widths[(i + j) % widths.length]} height={12} sx={{ borderRadius: '4px', minWidth: 40 }} />
        </Box>
      ))}
    </Box>
  );
  return (
    <Box sx={{ border: `1px solid ${sg.line}`, overflowX: 'auto', fontFamily: 'Inter, sans-serif' }}>
      <Box component="table" sx={{ width: '100%', minWidth: 'max-content', borderCollapse: 'separate', borderSpacing: 0 }}>
        <Box component="thead">
          <Box component="tr">
            {columns.map((c) => (
              <Box
                component="th"
                key={c.id}
                scope="col"
                sx={{ ...cell, height: 31, fontSize: 11, lineHeight: '16px', color: '#58585B', bgcolor: sg.tile, minWidth: c.minWidth, maxWidth: c.maxWidth }}
              >
                <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: '4px', '& svg': { fontSize: 12 } }}>
                  {c.label}
                  {c.info && <InfoTip text={c.info} label={c.label} />}
                </Box>
              </Box>
            ))}
          </Box>
        </Box>
        <Box component="tbody">
          {loading ? (
            Array.from({ length: skeletonRows }, (_, i) => skeletonRow(i))
          ) : rows.length === 0 && empty ? (
            <Box component="tr">
              <Box component="td" colSpan={columns.length} sx={{ p: 0, borderBottom: `1px solid ${sg.line}` }}>
                {empty}
              </Box>
            </Box>
          ) : (
            pageRows.map((r) => {
              const active = isActive?.(r);
              return (
                <Box
                  component="tr"
                  key={rowKey(r)}
                  onClick={onRowClick ? () => onRowClick(r) : undefined}
                  sx={{
                    cursor: onRowClick ? 'pointer' : 'default',
                    '& > td': { bgcolor: active ? sg.accentSoft : sg.paper },
                    '& > td[data-shaded]': { bgcolor: active ? sg.accentSoft : sg.tile },
                    '&:hover > td:not([data-shaded])': { bgcolor: active ? sg.accentSoft : '#FAFAFA' },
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
                        sx={{ ...cell, color: c.strong ? colors.ink : colors.ink600, fontWeight: c.strong ? 500 : 400, ...(c.maxWidth && { maxWidth: c.maxWidth, overflow: 'hidden', textOverflow: 'ellipsis' }) }}
                      >
                        {content}
                      </Box>
                    );
                  })}
                </Box>
              );
            })
          )}
        </Box>
        {!loading && rows.length > 0 && (
          <Box component="tfoot">
            <Box component="tr">
              {columns.map((c, i) => (
                <Box component="td" key={c.id} sx={{ ...cell, bgcolor: sg.tile, color: colors.ink, fontWeight: 500, borderBottom: 'none' }}>
                  {i === 0 ? totalLabel : c.total}
                </Box>
              ))}
            </Box>
          </Box>
        )}
      </Box>
      {/* Pager: rows per page, the range, previous / next — right-aligned, nothing on the left. */}
      {!loading && rows.length > 0 && (
        <Box sx={{ px: '12px', py: '10px', borderTop: `1px solid ${sg.line}`, bgcolor: sg.paper, position: 'sticky', left: 0 }}>
          <TablePager
            count={rows.length}
            page={current}
            rowsPerPage={perPage}
            options={[...new Set([25, 50, 100, pageSize])].sort((x, y) => x - y)}
            onPage={setPage}
            onRowsPerPage={(n) => {
              setPerPage(n);
              setPage(0);
            }}
          />
        </Box>
      )}
    </Box>
  );
}
