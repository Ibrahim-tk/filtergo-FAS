# Audit: `/settings` vs the reference settings pages

Measured with `getComputedStyle` at 1440×900 on 2026-11-30, before and after. Settings now always renders under the design-audit theme (`src/theme/polish.tsx`, enabled for `/settings` in `src/components/layout/AppShell.tsx`). No other page changed.

## Reference patterns

| Repo | Settings pattern | Evidence |
|---|---|---|
| payment-portal | 220px left nav (40px items, 8px 14px, radius 8, tinted selected); content ≤1104px, nav gap 32. Flat sections split by dividers. Header: 16/700 title + 14 #86868B description + **actions on the right**. 44px inputs, labels above | `apps/portal/src/pages/SettingsPage.jsx:16,78-86`, `components/settings/SettingsSideNav.jsx:20-70`, `SettingsProfilePanel.jsx:31-98` |
| Edge (Harmonization) | Top tabs → vertical sub-list → panel. Rows `label · description · control`, 32px gap, min-height 76, hairline per row. Preference pages use 36px controls | `app/common/pages/settings/preferences/harmonization/harmonization.styles.js:16-38,858-910`; `settingsStyle.js:179-183` |
| active-inactive | Label-left modal rows: label 14 bold + 14 #86868B description, 32px column gap | `src/components/ModalFormRow.tsx:15-23` |
| leads-revamp | Group headings 12/600 uppercase, 0.04em letter spacing; switch 36×20 | `src/index.css:3291-3298` |
| filtergo | Drawer 24px padding, 20/700 title, 12px footer gap | `src/components/CreateProposalDrawer.tsx:404-568` |

## Before → after

| Area | Before | After | Source |
|---|---|---|---|
| Tab underline | 2.5px | **2px** | `src/pages/SettingsPage.tsx` `tabsSx` |
| First tab inset | 4px | **0** | `tabsSx` |
| Nav item | 38px, 8.8px 14px, #6A6A70 | **40px, 8px 14px, #5B5B5F** | nav map in SettingsPage |
| Nav → content | 40px | **32px** | grid `columnGap: 4` |
| Content width | unbounded | **full width to the 32px page gutter** (tried the 1104px payment-portal cap; dropped so tables run edge to edge) | grid in SettingsPage |
| Section title | 18/600 | **16/700**, with an actions slot on the right | section header |
| Save / Reset / Cancel | below the fields, indented 176px | **in the section header, right side** (Save last) | `headerActions` |
| Disabled primary | grey rgba(0,0,0,.12) with a green border | **#A8DDB8 fill and border, white text** | `polishedTheme` `containedPrimary` |
| Buttons | 38px (contained: 38 because of the border) | **36px fixed**; small 32px · 6px 12px | `polishedTheme` `MuiButton` |
| Field rows | 160px label 13px #86868B, no divider, 48px | **220px label 14/500 #444446 + 13px description, hairline, min-height 64** | `Row` |
| Inputs / selects | 32px, 13px | **36px, 14px** | `fieldRootSx`, `filterSelectProps(…, 36)` |
| Table search | 32px, pill radius 999 | **36px, radius 8** | `src/components/fas/DataTable.tsx` (polished branch) |
| Table cells | 10px 12px; header 13px #86868B | **24px between columns, outer edges flush**; header 12/500 #5B5B5F | `DataTable.tsx` `polishedHeadSx`/`polishedCellSx` |
| Row actions | 30px, radius 6 | **32px, radius 8** | `src/components/fas/rowActions.ts` `rowActionSx(true)` |
| Pager ring | #E6E6E7 | **#D0CFD2** | `DataTable.tsx` |
| Override drawer header | 16px 20px; close r6 | **20px 24px; close r8** | drawer in SettingsPage |
| Drawer section labels | 11px, 0.06em, 20px padding | **12/600, 0.04em, #5B5B5F, 24px padding** | `Section` |
| Drawer actions | 40px | **36px · 8px 14px** (existing `useActionButtonSx`) | `src/components/fas/DrawerFooter.tsx` |
| Switch | 36×20 | unchanged (already matches all repos) | — |

## Side effect
Invoices layout D shares the polished theme, so its disabled primary buttons now also use the #A8DDB8 tint, and its contained buttons are a fixed 36px.

## Left as is
- Delete icon visible on every row: payment-portal hides it until hover. That is a behaviour change, not a style fix.
- Inputs stay 36px (Edge preference density) rather than payment-portal's 44px, because the label-left row layout was kept.
- The rows-per-page select stays 32px, matching Invoices D.
