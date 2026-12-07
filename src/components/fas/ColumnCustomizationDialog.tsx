import { useEffect, useMemo, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Drawer from '@mui/material/Drawer';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import CloseRounded from '@mui/icons-material/CloseRounded';
import DragIndicatorRounded from '@mui/icons-material/DragIndicatorRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { colors, radius } from '../../theme/tokens';

export type ColumnDef = {
  id: string;
  label: string;
  defaultVisible?: boolean;
};

type Props = {
  open: boolean;
  onClose: () => void;
  columns: ColumnDef[];
  visibleIds: string[];
  order: string[];
  onApply: (next: { visibleIds: string[]; order: string[] }) => void;
  /** `drawer` (layout E): a right sidebar with the two lists as collapsible sections. Defaults to the centred dialog. */
  variant?: 'dialog' | 'drawer';
};

type BodyProps = Omit<Props, 'open' | 'variant'>;

/** Draft visibility and order, edited until Apply. */
function useColumnDraft({ columns, visibleIds, order }: Pick<BodyProps, 'columns' | 'visibleIds' | 'order'>) {
  const [search, setSearch] = useState('');
  const [draftVisible, setDraftVisible] = useState<string[]>(() => visibleIds);
  const [draftOrder, setDraftOrder] = useState<string[]>(() => order);

  const labelById = useMemo(() => new Map(columns.map((c) => [c.id, c.label])), [columns]);

  // Show/Hide lists the shown columns together first (in their table order), then the hidden ones. The order is
  // set once, when the panel opens, so ticking or unticking a column never moves it under the cursor.
  const [listOrder] = useState<string[]>(() => {
    const shown = [...order.filter((id) => visibleIds.includes(id)), ...visibleIds.filter((id) => !order.includes(id))];
    return [...shown, ...columns.map((c) => c.id).filter((id) => !shown.includes(id))];
  });
  const listed = useMemo(() => {
    const rank = new Map(listOrder.map((id, i) => [id, i]));
    return [...columns].sort((x, y) => (rank.get(x.id) ?? Infinity) - (rank.get(y.id) ?? Infinity));
  }, [columns, listOrder]);

  const filteredCols = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return listed;
    return listed.filter((c) => c.label.toLowerCase().includes(q));
  }, [listed, search]);

  const toggle = (id: string) =>
    setDraftVisible((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const reset = () => {
    setDraftVisible(columns.filter((c) => c.defaultVisible !== false).map((c) => c.id));
    setDraftOrder(columns.map((c) => c.id));
  };

  /** Moves a shown column to `toIndex` among the shown columns; hidden ones keep their places. */
  const move = (id: string, toIndex: number) =>
    setDraftOrder((prev) => {
      const visible = prev.filter((x) => x !== id && draftVisible.includes(x));
      const next = prev.filter((x) => x !== id);
      if (toIndex >= visible.length) {
        const last = visible[visible.length - 1];
        next.splice(last ? next.indexOf(last) + 1 : next.length, 0, id);
      } else {
        next.splice(next.indexOf(visible[Math.max(0, toIndex)]), 0, id);
      }
      return next;
    });

  /** Hide every column (pinned ones stay), or show them all again. */
  const setAll = (visible: boolean) => setDraftVisible(visible ? columns.map((c) => c.id) : []);

  return { search, setSearch, draftVisible, draftOrder, labelById, filteredCols, toggle, reset, move, setAll };
}

type Draft = ReturnType<typeof useColumnDraft>;

function ColumnSearch({ draft }: { draft: Draft }) {
  return (
    <TextField
      size="small"
      fullWidth
      placeholder="Search a column"
      value={draft.search}
      onChange={(e) => draft.setSearch(e.target.value)}
      slotProps={{
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <SearchRounded sx={{ fontSize: 18, color: colors.ink500 }} />
            </InputAdornment>
          ),
        },
      }}
      sx={{ '& .MuiOutlinedInput-root': { borderRadius: `${radius.md}px`, fontSize: 13 } }}
    />
  );
}

function ShowHideList({ draft }: { draft: Draft }) {
  return (
    <>
      {draft.filteredCols.map((col) => (
        <Box key={col.id} sx={{ borderBottom: `1px solid ${colors.line}`, px: 1.5 }}>
          <FormControlLabel
            control={
              <Checkbox
                size="small"
                checked={draft.draftVisible.includes(col.id)}
                onChange={() => draft.toggle(col.id)}
                sx={{ color: colors.ink400, '&.Mui-checked': { color: colors.green } }}
              />
            }
            label={<Typography sx={{ fontSize: 13, color: colors.ink }}>{col.label}</Typography>}
            sx={{ width: '100%', mx: 0, py: 0.5 }}
          />
        </Box>
      ))}
      {!draft.filteredCols.length && (
        <Typography sx={{ px: 1.5, py: 2, fontSize: 13, color: colors.ink600 }}>No columns match.</Typography>
      )}
    </>
  );
}

/** Easing for rows sliding aside and the dropped row settling: quick start, soft landing. */
const SNAP = 'cubic-bezier(0.2, 0, 0, 1)';
const SNAP_MS = 180;

type DragState = {
  id: string;
  from: number;
  /** Pointer travel since the press, in px. */
  dy: number;
  rowH: number;
  /** Released: the row is gliding into its slot before the order commits. */
  settling: boolean;
};

/**
 * Drag to reorder, pointer-driven. Pick a row up and it lifts and follows the pointer; the rows it passes
 * slide aside to open its slot, a dashed outline marks where it will land, and the numbers show the order it
 * will make. On release it glides into the slot, then the order commits. Keyboard: focus a row's handle and
 * use the arrow keys.
 */
function RearrangeList({ draft, dotted = false }: { draft: Draft; dotted?: boolean }) {
  const ids = draft.draftOrder.filter((id) => draft.draftVisible.includes(id));
  const [drag, setDrag] = useState<DragState | null>(null);
  const [startY, setStartY] = useState(0);
  const handles = useRef(new Map<string, HTMLElement>());
  const [focusId, setFocusId] = useState<string | null>(null);

  useEffect(() => {
    if (focusId) handles.current.get(focusId)?.focus();
  }, [focusId, draft.draftOrder]);

  const n = ids.length;
  const over = drag ? Math.min(n - 1, Math.max(0, drag.from + Math.round(drag.dy / drag.rowH))) : -1;
  /** The order the drop will make, for the live numbers. */
  const preview = drag ? (() => {
    const rest = ids.filter((x) => x !== drag.id);
    rest.splice(over, 0, drag.id);
    return rest;
  })() : ids;

  const start = (e: React.PointerEvent<HTMLElement>, id: string, index: number) => {
    if (e.button !== 0 || drag) return;
    const row = e.currentTarget.closest('[data-row]') as HTMLElement | null;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // No capturable pointer (e.g. a synthetic event); moves still arrive while over the row.
    }
    e.preventDefault();
    setStartY(e.clientY);
    setDrag({ id, from: index, dy: 0, rowH: row?.offsetHeight ?? 41, settling: false });
  };
  const moveTo = (e: React.PointerEvent<HTMLElement>) => {
    if (!drag || drag.settling) return;
    // Keep the row inside the list, with a little give at the ends.
    const min = -drag.from * drag.rowH - 8;
    const max = (n - 1 - drag.from) * drag.rowH + 8;
    setDrag({ ...drag, dy: Math.min(max, Math.max(min, e.clientY - startY)) });
  };
  const end = () => {
    if (!drag || drag.settling) return;
    const target = over;
    // Glide into the slot, then commit with transitions off so nothing jumps.
    setDrag({ ...drag, dy: (target - drag.from) * drag.rowH, settling: true });
    window.setTimeout(() => {
      if (target !== drag.from) draft.move(drag.id, target);
      setDrag(null);
    }, SNAP_MS);
  };
  const onKey = (e: React.KeyboardEvent, id: string, index: number) => {
    const to = e.key === 'ArrowUp' ? index - 1 : e.key === 'ArrowDown' ? index + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null;
    if (to === null || to < 0 || to >= n || to === index) return;
    e.preventDefault();
    draft.move(id, to);
    setFocusId(id);
  };

  const dragLabel = drag ? draft.labelById.get(drag.id) ?? drag.id : '';

  return (
    <Box>
      {/* No visible hint line; screen readers still hear where the held row will land. */}
      <Box
        aria-live="polite"
        sx={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }}
      >
        {drag ? `${dragLabel}, position ${over + 1} of ${n}` : ''}
      </Box>
      <Box sx={{ position: 'relative' }}>
        {/* Landing line: a dark grey rule on the edge of the slot the row will drop into (leading edge in the drag direction). */}
        {drag && over !== drag.from && (
          <Box
            aria-hidden
            sx={{
              position: 'absolute',
              zIndex: 3,
              left: 0,
              right: 0,
              top: (over > drag.from ? (over + 1) * drag.rowH : over * drag.rowH) - 1,
              height: 2,
              borderRadius: 1,
              // ink700 (#6A6A70) mixed 50% with white.
              bgcolor: '#B5B5B8',
              transition: `top ${SNAP_MS}ms ${SNAP}`,
              pointerEvents: 'none',
            }}
          />
        )}
        {ids.map((id, index) => {
          const dragging = drag?.id === id;
          let shift = 0;
          if (drag && !dragging) {
            if (drag.from < over && index > drag.from && index <= over) shift = -drag.rowH;
            if (drag.from > over && index >= over && index < drag.from) shift = drag.rowH;
          }
          const y = dragging ? drag!.dy : shift;
          const label = draft.labelById.get(id) ?? id;
          return (
            <Box
              key={id}
              data-row
              sx={{
                position: 'relative',
                zIndex: dragging ? 2 : 1,
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                py: 1,
                px: 1,
                borderBottom: `1px solid ${dragging ? 'transparent' : colors.line}`,
                borderRadius: 0,
                bgcolor: dragging ? colors.paper : 'transparent',
                boxShadow: dragging ? '0 2px 8px rgba(16, 24, 40, 0.08), 0 0 0 1px rgba(16, 24, 40, 0.05)' : 'none',
                transform: `translate3d(0, ${y}px, 0)${dragging && !drag!.settling ? ' scale(1.02)' : ''}`,
                // The held row tracks the pointer 1:1; everything else (and the drop) eases.
                transition:
                  dragging && !drag!.settling
                    ? 'box-shadow 120ms ease'
                    : drag
                      ? `transform ${SNAP_MS}ms ${SNAP}, box-shadow ${SNAP_MS}ms ease`
                      : 'none',
                userSelect: 'none',
                touchAction: 'none',
                cursor: dragging ? 'grabbing' : 'grab',
                '&:hover .drag-handle': { color: colors.ink700 },
              }}
              onPointerDown={(e) => start(e, id, index)}
              onPointerMove={moveTo}
              onPointerUp={end}
              onPointerCancel={end}
            >
              <Typography
                sx={{ width: dotted ? 28 : 22, fontSize: dotted ? 13 : 12, color: dragging ? colors.ink : colors.ink600, fontWeight: dragging ? 700 : 400, fontVariantNumeric: 'tabular-nums' }}
              >
                {preview.indexOf(id) + 1}
                {dotted ? '.' : ''}
              </Typography>
              <Typography sx={{ flex: 1, fontSize: 13, fontWeight: dragging ? 600 : 400 }}>{label}</Typography>
              <Box
                component="span"
                role="button"
                tabIndex={0}
                className="drag-handle"
                ref={(el: HTMLElement | null) => {
                  if (el) handles.current.set(id, el);
                  else handles.current.delete(id);
                }}
                aria-label={`Move ${label}, position ${index + 1} of ${n}. Use the arrow keys.`}
                onKeyDown={(e) => onKey(e, id, index)}
                sx={{
                  display: 'inline-flex',
                  borderRadius: `${radius.sm}px`,
                  color: dragging ? colors.ink700 : colors.ink500,
                  transition: 'color 120ms ease',
                  '&:focus-visible': { outline: `2px solid ${colors.green}`, outlineOffset: 1 },
                }}
              >
                <DragIndicatorRounded sx={{ fontSize: 18 }} />
              </Box>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}

function FooterButtons({
  draft,
  onClose,
  onApply,
  applyLabel = 'Apply changes',
  allowEmpty = false,
}: {
  draft: Draft;
  onClose: () => void;
  onApply: BodyProps['onApply'];
  applyLabel?: string;
  /** The sidebar allows hiding every column (the pinned ones remain). */
  allowEmpty?: boolean;
}) {
  return (
    <Box sx={{ display: 'flex', gap: 1 }}>
      <Button variant="text" color="secondary" onClick={onClose}>
        Cancel
      </Button>
      <Button variant="outlined" color="secondary" onClick={draft.reset} sx={{ bgcolor: 'common.white' }}>
        Reset
      </Button>
      <Button
        variant="contained"
        disabled={!allowEmpty && draft.draftVisible.length === 0}
        onClick={() => {
          onApply({ visibleIds: draft.draftVisible, order: draft.draftOrder });
          onClose();
        }}
      >
        {applyLabel}
      </Button>
    </Box>
  );
}

function ColumnCustomizationBody({ onClose, columns, visibleIds, order, onApply }: BodyProps) {
  const draft = useColumnDraft({ columns, visibleIds, order });
  return (
    <>
      <DialogTitle
        sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 3, py: 2, borderBottom: `1px solid ${colors.line}` }}
      >
        <Typography sx={{ fontSize: 16, fontWeight: 700 }}>Column Customization</Typography>
        <IconButton size="small" onClick={onClose} aria-label="Close">
          <CloseRounded fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ p: 0, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <Box sx={{ borderRight: { sm: `1px solid ${colors.line}` }, minHeight: 360 }}>
          <Box sx={{ px: 2.5, pt: 2, pb: 1.5 }}>
            <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 1.25 }}>Show/Hide Columns</Typography>
            <ColumnSearch draft={draft} />
          </Box>
          <Box sx={{ maxHeight: 320, overflow: 'auto', px: 1 }}>
            <ShowHideList draft={draft} />
          </Box>
        </Box>

        <Box sx={{ minHeight: 360 }}>
          <Box sx={{ px: 2.5, pt: 2, pb: 1.5 }}>
            <Typography sx={{ fontSize: 13, fontWeight: 600 }}>Rearrange Columns</Typography>
          </Box>
          <Box sx={{ maxHeight: 360, overflow: 'auto', px: 2, pb: 2 }}>
            <RearrangeList draft={draft} />
          </Box>
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2, borderTop: `1px solid ${colors.line}`, justifyContent: 'flex-end', gap: 1, flexWrap: 'wrap' }}>
        <FooterButtons draft={draft} onClose={onClose} onApply={onApply} />
      </DialogActions>
    </>
  );
}

/**
 * Layout E: a wide right-hand panel. Title and close on top; Show/Hide on the left and Rearrange on the right,
 * each scrolling on its own; the actions along the bottom.
 */
function ColumnCustomizationSidebar({ onClose, columns, visibleIds, order, onApply }: BodyProps) {
  const draft = useColumnDraft({ columns, visibleIds, order });
  const allHidden = draft.draftVisible.length === 0;
  const heading = { fontSize: 15, fontWeight: 700, color: colors.ink, mb: 1.5 } as const;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      <Box
        sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, px: 3, height: 64, borderBottom: `1px solid ${colors.line}`, flexShrink: 0 }}
      >
        <Typography component="h2" sx={{ fontSize: 18, fontWeight: 700, color: colors.ink }}>
          Column Customization
        </Typography>
        <Tooltip title="Close">
          <IconButton size="small" onClick={onClose} aria-label="Close" sx={{ width: 32, height: 32, borderRadius: `${radius.sm}px`, color: colors.ink700 }}>
            <CloseRounded fontSize="small" />
          </IconButton>
        </Tooltip>
      </Box>

      <Box sx={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <Box sx={{ minHeight: 0, display: 'flex', flexDirection: 'column', borderRight: { sm: `1px solid ${colors.line}` } }}>
          <Box sx={{ px: 3, pt: 2.5, pb: 1.5, flexShrink: 0 }}>
            <Typography component="h3" sx={heading}>
              Show/Hide Columns
            </Typography>
            <ColumnSearch draft={draft} />
          </Box>
          <Box sx={{ flex: 1, minHeight: 0, overflow: 'auto', px: 1.5, pb: 2 }}>
            <ShowHideList draft={draft} />
          </Box>
        </Box>

        <Box sx={{ minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          <Box sx={{ px: 3, pt: 2.5, flexShrink: 0 }}>
            <Typography component="h3" sx={heading}>
              Rearrange Columns
            </Typography>
          </Box>
          <Box sx={{ flex: 1, minHeight: 0, overflow: 'auto', px: 2, pb: 2 }}>
            {allHidden ? (
              <Typography sx={{ px: 1, py: 2, fontSize: 13, color: colors.ink600 }}>All columns are hidden. Only the frozen columns on the left will show.</Typography>
            ) : (
              <RearrangeList draft={draft} dotted />
            )}
          </Box>
        </Box>
      </Box>

      <Box
        sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 2, flexWrap: 'wrap', px: 3, py: 2, borderTop: `1px solid ${colors.line}`, flexShrink: 0 }}
      >
        <FooterButtons draft={draft} onClose={onClose} onApply={onApply} applyLabel="Apply to Columns" />
      </Box>
    </Box>
  );
}

export function ColumnCustomizationDialog({ open, onClose, columns, visibleIds, order, onApply, variant = 'dialog' }: Props) {
  if (variant === 'drawer') {
    return (
      <Drawer
        anchor="right"
        open={open}
        onClose={onClose}
        slotProps={{ backdrop: { sx: { backgroundColor: 'rgba(38, 37, 39, 0.28)' } } }}
        PaperProps={{ sx: { width: { xs: '100%', md: 880 }, maxWidth: '100%', boxShadow: '-8px 0 24px rgba(16, 24, 40, 0.08)' } }}
      >
        {open ? <ColumnCustomizationSidebar onClose={onClose} columns={columns} visibleIds={visibleIds} order={order} onApply={onApply} /> : null}
      </Drawer>
    );
  }
  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      PaperProps={{ sx: { borderRadius: `${radius.lg}px`, overflow: 'hidden' } }}
    >
      {open ? <ColumnCustomizationBody onClose={onClose} columns={columns} visibleIds={visibleIds} order={order} onApply={onApply} /> : null}
    </Dialog>
  );
}
