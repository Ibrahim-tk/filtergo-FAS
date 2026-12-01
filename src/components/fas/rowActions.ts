import { colors } from '../../theme/tokens';
import { polish } from '../../theme/polish';

// Row actions: Sync is a light grey outlined button; Delete is a soft red button.
const actionBtnBase = { width: 30, height: 30, borderRadius: '6px', borderWidth: 1, borderStyle: 'solid' } as const;
export const syncBtnSx = {
  ...actionBtnBase,
  borderColor: colors.line,
  bgcolor: colors.paper,
  color: colors.ink600,
  '&:hover': { borderColor: colors.ink400, bgcolor: colors.surfaceAlt, color: colors.ink },
};
export const deleteBtnSx = {
  ...actionBtnBase,
  borderColor: 'rgba(179, 35, 24, 0.24)',
  bgcolor: colors.redSoft,
  color: colors.red,
  '&:hover': { borderColor: colors.red, bgcolor: '#FEE4E2' },
};


/** Row action styles; the design-audit theme uses 32px with an 8px radius (SoT §5). */
export function rowActionSx(polished: boolean) {
  if (!polished) return { sync: syncBtnSx, del: deleteBtnSx };
  const size = { width: polish.control.sm, height: polish.control.sm, borderRadius: `${polish.radius.md}px` };
  return {
    sync: { ...syncBtnSx, ...size, '&:hover': { ...syncBtnSx['&:hover'], bgcolor: polish.hover } },
    del: { ...deleteBtnSx, ...size },
  };
}
