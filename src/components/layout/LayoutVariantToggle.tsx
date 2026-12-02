import { useSearchParams } from 'react-router-dom';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { colors, radius } from '../../theme/tokens';

export type LayoutVariant = 'a' | 'b' | 'c' | 'd' | 'e';
/** The structural layout a variant renders. D is layout C with the design-audit fixes on top; E starts as a copy of D. */
export type BaseLayout = Exclude<LayoutVariant, 'd' | 'e'>;
export const baseLayout = (v: LayoutVariant): BaseLayout => (v === 'd' || v === 'e' ? 'c' : v);
/** Layouts that render under the design-audit theme and its behaviour tweaks (D, and E as its copy). */
export const isPolishedLayout = (v: LayoutVariant) => v === 'd' || v === 'e';

const OPTIONS: { value: LayoutVariant; label: string; hint: string }[] = [
  { value: 'a', label: 'A', hint: 'Layout A' },
  { value: 'b', label: 'B', hint: 'Layout B' },
  { value: 'c', label: 'C', hint: 'Layout C' },
  { value: 'd', label: 'D', hint: 'Layout D: layout C with the design-audit fixes' },
  { value: 'e', label: 'E', hint: 'Layout E: a copy of layout D' },
];

/** Temporarily off: only layout E is shown and the A–E switch is hidden. Set to true to bring both back. */
const LAYOUT_SWITCH_ENABLED = false;

/** Layout preference, kept in the URL (?layout=b) so a reload or a shared link keeps it; E when absent. */
export function useLayoutVariant(): [LayoutVariant, (v: LayoutVariant) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get('layout');
  const variant: LayoutVariant =
    LAYOUT_SWITCH_ENABLED && (raw === 'a' || raw === 'b' || raw === 'c' || raw === 'd') ? raw : 'e';
  const setVariant = (v: LayoutVariant) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (v === 'e') next.delete('layout');
        else next.set('layout', v);
        return next;
      },
      { replace: true },
    );
  return [variant, setVariant];
}

/** Compact segmented A | B switch for the top bar. */
export function LayoutVariantToggle() {
  const [variant, setVariant] = useLayoutVariant();
  if (!LAYOUT_SWITCH_ENABLED) return null;
  // Layout D: 28px items on a white track, matching the period segment beside it (SoT §5).
  const polished = isPolishedLayout(variant);
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <Typography sx={{ fontSize: 12, fontWeight: 500, color: colors.ink600, display: { xs: 'none', md: 'block' } }}>
        Layout
      </Typography>
      <Box
        role="radiogroup"
        aria-label="Page layout"
        sx={{
          display: 'flex',
          p: '2px',
          gap: '2px',
          borderRadius: `${radius.md}px`,
          bgcolor: polished ? colors.paper : colors.surface,
          border: `1px solid ${colors.line}`,
        }}
      >
        {OPTIONS.map((o) => {
          const on = variant === o.value;
          return (
            <Tooltip key={o.value} title={o.hint}>
              <ButtonBase
                role="radio"
                aria-checked={on}
                onClick={() => setVariant(o.value)}
                sx={{
                  minWidth: 32,
                  height: polished ? 28 : 26,
                  px: 1,
                  borderRadius: `${radius.sm}px`,
                  fontSize: 12,
                  fontWeight: 700,
                  fontFamily: 'inherit',
                  color: on ? (polished ? '#fff' : colors.ink) : colors.ink600,
                  bgcolor: on ? (polished ? colors.green : colors.paper) : 'transparent',
                  boxShadow: on ? '0 1px 2px rgba(16, 24, 40, 0.08)' : 'none',
                  transition: 'background-color 120ms ease, color 120ms ease',
                  '&:hover': { color: colors.ink },
                }}
              >
                {o.label}
              </ButtonBase>
            </Tooltip>
          );
        })}
      </Box>
    </Box>
  );
}
