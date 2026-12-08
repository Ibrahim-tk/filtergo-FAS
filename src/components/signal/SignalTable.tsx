import { useState, type ReactNode } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import { InfoTip } from '../fas/FranchiseDetailHeader';
import { sg } from './signalTokens';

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
 * and a grey bold total row (for every row, not just the page). Paged like Stripe's lists: `pageSize` rows at a time, with
 * "1–100 of 1,336 results" and Previous / Next under the table.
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
  /** Rows per page. */
  pageSize?: number;
}) {
  const widths = ['70%', '55%', '85%', '62%', '48%'];
  const [page, setPage] = useState(0);
  // New rows (another date range, franchise, filter or search) start again on the first page.
  const [rowsSeen, setRowsSeen] = useState(rows);
  if (rowsSeen !== rows) {
    setRowsSeen(rows);
    setPage(0);
  }
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, pageCount - 1);
  const from = current * pageSize;
  const pageRows = rows.slice(from, from + pageSize);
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
                    '& > td': { bgcolor: active ? sg.accentSoft : sg.paper, color: '#858487' },
                    '& > td:first-of-type': { color: sg.body },
                    '& > td[data-shaded]': { bgcolor: active ? sg.accentSoft : sg.tile, color: '#3F3F3F' },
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
                        sx={{ ...cell, ...(c.maxWidth && { maxWidth: c.maxWidth, overflow: 'hidden', textOverflow: 'ellipsis' }) }}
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
                <Box component="td" key={c.id} sx={{ ...cell, bgcolor: sg.tile, color: sg.black, fontWeight: 600, borderBottom: 'none' }}>
                  {i === 0 ? totalLabel : c.total}
                </Box>
              ))}
            </Box>
          </Box>
        )}
      </Box>
      {/* Stripe-style pager: how many are in view on the left, Previous / Next on the right. */}
      {!loading && rows.length > 0 && (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, px: '12px', py: '10px', borderTop: `1px solid ${sg.line}`, bgcolor: sg.paper, position: 'sticky', left: 0 }}>
          <Typography sx={{ fontFamily: 'inherit', fontSize: 13, color: sg.label, fontVariantNumeric: 'tabular-nums' }}>
            <Box component="span" sx={{ fontWeight: 600, color: sg.ink }}>{(from + 1).toLocaleString()}–{(from + pageRows.length).toLocaleString()}</Box> of{' '}
            <Box component="span" sx={{ fontWeight: 600, color: sg.ink }}>{rows.length.toLocaleString()}</Box> results
          </Typography>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button variant="outlined" color="secondary" size="small" disabled={current === 0} onClick={() => setPage(current - 1)}>
              Previous
            </Button>
            <Button variant="outlined" color="secondary" size="small" disabled={current >= pageCount - 1} onClick={() => setPage(current + 1)}>
              Next
            </Button>
          </Box>
        </Box>
      )}
    </Box>
  );
}
