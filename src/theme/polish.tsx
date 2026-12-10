import { createContext, useContext, type ReactNode } from 'react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { theme } from './index';
import { colors } from './tokens';

/**
 * Layout D: layout C plus the micro-design fixes from design-audit/AUDIT_invoices_layout-c.md,
 * aligned to design-audit/SOURCE_OF_TRUTH.md. Everything here is scoped to layout D,
 * so layouts A, B and C keep rendering exactly as before.
 */
export const polish = {
  /** Muted surface, used for hover fills. Replaces surfaceAlt #F6F6F8 (SoT §4). */
  hover: colors.surface,
  /** Table header text (SoT §9). */
  headText: '#5B5B5F',
  /** Round pagination and icon rings (SoT §3 strokeStrong). */
  strokeStrong: colors.ink400,
  /** Input hover border (SoT §3 strokeHover). */
  strokeHover: colors.ink500,
  /** 4px brand ring at 10% (SoT §6). */
  focusRing: '0 0 0 4px rgba(45, 165, 81, 0.10)',
  /** Spec radii (SoT §2). */
  radius: { xs: 4, sm: 6, md: 8, modal: 12, pill: 16 },
  /** Control heights (SoT §5, §6). */
  control: { sm: 32, md: 36, field: 44 },
  /** Table cell side padding for every table: 20px a side, so columns sit 40px apart. */
  cellPx: 2.5,
  /** Disabled primary: brand tint with white text (EDGE tenantBranding.js:9, PP muiButton.js). */
  brandDisabled: '#A8DDB8',
} as const;

export const polishedTheme = createTheme(theme, {
  components: {
    MuiButton: {
      styleOverrides: {
        // Fixed heights so the 1px border never pushes a button past the spec (SoT §5).
        // Controls (buttons, inputs, menus, pagination) use the body size, 13px.
        root: { minHeight: polish.control.md, height: polish.control.md, gap: 0, fontSize: 13 },
        sizeSmall: { padding: '6px 12px', minHeight: polish.control.sm, height: polish.control.sm, fontSize: 13, lineHeight: '18px' },
        sizeLarge: { height: polish.control.field },
        text: { height: 'auto' },
        outlinedPrimary: { '&:hover': { borderColor: colors.ink400, backgroundColor: polish.hover } },
        outlinedSecondary: { '&:hover': { borderColor: colors.ink400, backgroundColor: polish.hover } },
        containedPrimary: {
          '&.Mui-disabled': { backgroundColor: polish.brandDisabled, borderColor: polish.brandDisabled, color: '#FFFFFF', boxShadow: 'none' },
        },
        startIcon: { marginRight: 8 },
        endIcon: { marginLeft: 8 },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: { borderRadius: polish.radius.md, '&:hover': { backgroundColor: polish.hover } },
        sizeSmall: { width: polish.control.sm, height: polish.control.sm, padding: 0 },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: polish.strokeHover },
          '&.Mui-focused': { boxShadow: polish.focusRing },
        },
        // Form fields in drawers and dialogs: 44px (SoT §6). Small toolbar fields stay compact.
        input: { padding: '10px 14px', height: 24 },
        inputSizeSmall: { height: 20 },
      },
    },
    MuiMenuItem: {
      styleOverrides: { root: { fontSize: 13, '&:hover': { backgroundColor: polish.hover } } },
    },
    MuiToggleButton: {
      styleOverrides: { root: { '&:hover': { backgroundColor: polish.hover } } },
    },
    MuiInputBase: { styleOverrides: { root: { fontSize: 13 } } },
    MuiTablePagination: {
      styleOverrides: { selectLabel: { fontSize: 13 }, displayedRows: { fontSize: 13 }, select: { fontSize: 13 } },
    },
    MuiChip: {
      styleOverrides: {
        // Same shape as StatusChip: 20px, 8px sides, fully round, 12/500.
        root: { borderRadius: 999, height: 20, fontSize: 12, fontWeight: 500 },
        label: { paddingLeft: 8, paddingRight: 8 },
      },
    },
    MuiPaper: { styleOverrides: { outlined: { borderRadius: polish.radius.md } } },
    MuiCard: { styleOverrides: { root: { borderRadius: polish.radius.md } } },
    MuiTableContainer: { styleOverrides: { root: { borderRadius: polish.radius.md } } },
    MuiTableHead: {
      styleOverrides: {
        root: {
          '& .MuiTableCell-root': { color: polish.headText, fontSize: 12, lineHeight: '18px' },
        },
      },
    },
    MuiTooltip: {
      styleOverrides: { tooltip: { padding: '8px 12px', borderRadius: polish.radius.md } },
    },
    MuiDialogActions: { styleOverrides: { root: { gap: 12 } } },
  },
});

const PolishContext = createContext(false);

/** True inside layout D. Components use it to switch to the spec values. */
export function usePolish() {
  return useContext(PolishContext);
}

/** Wraps a subtree in the layout D theme and flag. Renders children untouched when off. */
export function PolishProvider({ on, children }: { on: boolean; children: ReactNode }) {
  if (!on) return <>{children}</>;
  return (
    <ThemeProvider theme={polishedTheme}>
      <PolishContext.Provider value>{children}</PolishContext.Provider>
    </ThemeProvider>
  );
}
