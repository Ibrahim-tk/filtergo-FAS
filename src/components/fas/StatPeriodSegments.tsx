import { useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Popover from '@mui/material/Popover';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined';
import { colors, radius, transition } from '../../theme/tokens';
import { SegmentPill } from '../ui/SegmentPill';
import { STAT_PERIODS, STAT_PERIODS_E, STAT_PERIOD_LABEL, statPeriodRange, todayIso, type DateRange, type StatPeriod } from '../../utils/period';
import Tooltip from '@mui/material/Tooltip';
import { formatDate } from '../../utils/payable';

type Props = {
  value: StatPeriod;
  onChange: (p: StatPeriod) => void;
  /**
   * Layout E: the FilterGo prototypes' segmented switch (white track, 1px #E6E6E7 border, 8px radius, 2px inset;
   * 6px-radius items, 14/500, grey #6A6A70 until selected) plus a "Custom" segment that picks a date range.
   */
  variantE?: boolean;
  /** The custom range in use; while set, the Custom segment is the selected one. */
  custom?: DateRange | null;
  onCustomChange?: (range: DateRange | null) => void;
};

/** Layout C/D/E: segmented period switch beside Export; the selected segment takes the accent green. */
export function StatPeriodSegments({ value, onChange, variantE = false, custom = null, onCustomChange }: Props) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [draft, setDraft] = useState<DateRange>(() => custom ?? { from: todayIso(), to: todayIso() });

  const item = (on: boolean) =>
    variantE
      ? {
          height: 30,
          px: 2,
          gap: 0.75,
          borderRadius: '6px',
          fontSize: 14,
          fontWeight: 500,
          fontFamily: 'inherit',
          whiteSpace: 'nowrap',
          position: 'relative' as const,
          zIndex: 1,
          color: on ? colors.paper : colors.ink700,
          bgcolor: 'transparent',
          transition: transition(['background-color', 'color']),
          '&:hover': { color: on ? colors.paper : colors.ink, bgcolor: on ? 'transparent' : colors.surface },
          '&:focus-visible': { outline: `2px solid ${colors.green}`, outlineOffset: 1 },
        }
      : {
          px: 1.5,
          borderRadius: `${radius.sm}px`,
          fontSize: 13,
          fontWeight: 600,
          fontFamily: 'inherit',
          whiteSpace: 'nowrap',
          position: 'relative' as const,
          zIndex: 1,
          color: on ? colors.paper : colors.ink600,
          bgcolor: 'transparent',
          transition: transition(['background-color', 'color']),
          '&:hover': { color: on ? colors.paper : colors.ink, bgcolor: on ? 'transparent' : colors.surface },
        };

  const customOn = !!custom;
  const customLabel = custom
    ? custom.from === custom.to
      ? formatDate(custom.from)
      : `${formatDate(custom.from)} – ${formatDate(custom.to)}`
    : 'Custom';
  const valid = !!draft.from && !!draft.to && draft.from <= draft.to;

  return (
    <>
      <Box
        role="radiogroup"
        aria-label="Period"
        sx={
          variantE
            ? { position: 'relative', display: 'flex', alignItems: 'center', height: 36, p: '2px', gap: '2px', borderRadius: '8px', border: `1px solid ${colors.line}`, bgcolor: colors.paper }
            : { position: 'relative', display: 'flex', height: 36, p: '3px', gap: '2px', borderRadius: `${radius.md}px`, border: `1px solid ${colors.line}`, bgcolor: colors.paper }
        }
      >
        {/* The selected fill slides between options. */}
        <SegmentPill color={colors.green} inset={variantE ? 2 : 3} />
        {(variantE ? STAT_PERIODS_E : STAT_PERIODS).map((p) => {
          const on = !customOn && p === value;
          const button = (
            <ButtonBase
              key={p}
              role="radio"
              aria-checked={on}
              onClick={() => {
                if (customOn) onCustomChange?.(null);
                onChange(p);
              }}
              sx={item(on)}
            >
              {STAT_PERIOD_LABEL[p]}
            </ButtonBase>
          );
          // Layout E: hovering a rolling period shows the dates it covers.
          return variantE && p !== 'all' ? (
            <Tooltip key={p} title={statPeriodRange(p).label}>
              {button}
            </Tooltip>
          ) : (
            button
          );
        })}
        {variantE && onCustomChange && (
          <ButtonBase
            role="radio"
            aria-checked={customOn}
            aria-haspopup="dialog"
            onClick={(e) => {
              setDraft(custom ?? { from: todayIso(), to: todayIso() });
              setAnchor(e.currentTarget);
            }}
            sx={item(customOn)}
          >
            <CalendarTodayOutlined sx={{ fontSize: 15 }} />
            {customLabel}
          </ButtonBase>
        )}
      </Box>

      {variantE && onCustomChange && (
        <Popover
          open={!!anchor}
          anchorEl={anchor}
          onClose={() => setAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          slotProps={{ paper: { sx: { mt: 1, p: 2, width: 320, borderRadius: '8px', border: `1px solid ${colors.line}`, boxShadow: '0 8px 24px rgba(16, 24, 40, 0.08)' } } }}
        >
          <Typography sx={{ fontSize: 14, fontWeight: 600, color: colors.ink, mb: 1.5 }}>Custom range</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
            {(['from', 'to'] as const).map((k) => (
              <TextField
                key={k}
                type="date"
                size="small"
                label={k === 'from' ? 'From' : 'To'}
                value={draft[k]}
                onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))}
                slotProps={{ inputLabel: { shrink: true } }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px', fontSize: 13 } }}
              />
            ))}
          </Box>
          {draft.from && draft.to && draft.from > draft.to && (
            <Typography sx={{ fontSize: 12, color: colors.red, mt: 1 }}>The start date is after the end date.</Typography>
          )}
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 2 }}>
            {customOn && (
              <Button
                variant="text"
                color="secondary"
                onClick={() => {
                  onCustomChange(null);
                  setAnchor(null);
                }}
                sx={{ mr: 'auto' }}
              >
                Clear
              </Button>
            )}
            <Button variant="outlined" color="secondary" onClick={() => setAnchor(null)}>
              Cancel
            </Button>
            <Button
              variant="contained"
              disabled={!valid}
              onClick={() => {
                onCustomChange(draft);
                setAnchor(null);
              }}
            >
              Apply
            </Button>
          </Box>
        </Popover>
      )}
    </>
  );
}
