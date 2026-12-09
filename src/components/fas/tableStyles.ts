import { colors } from '../../theme/tokens';
import { polish } from '../../theme/polish';

/**
 * The one set of table properties every table uses (Invoices, Bills, Reports, Settings, the audit log):
 * header type and colour, cell type, row stroke, and the shared side padding (16px a side, 32px between columns).
 */
export const tableHeadSx = {
  bgcolor: colors.paper,
  color: polish.headText,
  fontWeight: 500,
  fontSize: 12,
  lineHeight: '18px',
  py: 1.75,
  px: polish.cellPx,
  textAlign: 'left' as const,
  borderBottom: `1px solid ${colors.line}`,
  whiteSpace: 'nowrap' as const,
};

export const tableCellSx = {
  py: 1.5,
  px: polish.cellPx,
  fontSize: 13,
  borderBottom: `1px solid ${colors.line}`,
  whiteSpace: 'nowrap' as const,
};

/** Row hover, as on the Invoices and Bills tables. */
export const tableRowHoverSx = { '&:hover': { bgcolor: colors.rowHover } };
