# Audit: `/invoices?layout=c` vs SOURCE_OF_TRUTH

Measured with `getComputedStyle` in the browser at 1440×900, on 2026-11-30. Coverage: the main page plus the invoice drawer (I193505). Spec refs (§n) point to [SOURCE_OF_TRUTH.md](SOURCE_OF_TRUTH.md).
Severity: **H** = visible on every screen or breaks a 5-of-5 consensus · **M** = noticeable drift · **L** = polish.

## What already matches ✅
- Main stroke #E6E6E7 is used for 119 borders, and fieldsets, menus and the drawer header/footer all use it (§3).
- Default button padding is `8px 14px` with radius 8 (§5).
- The radius scale 6/8/12/pill is in place (`src/theme/tokens.ts:46-51`) (§2).
- Primary green #2DA551 with hover #259647 matches FG.
- The menu paper (1px #E6E6E7, 8px radius, list padding 4px) and dialog radius 12 match (§8).
- The segmented "All / Today / This week" uses a 1px #E6E6E7 container with radius 8, 3px padding and 28px items with radius 6 (§5).
- Drawer footer action gap is 12px (§1).

---

## 1. Buttons

| Element | Current (measured) | Spec | Sev | Source |
|---|---|---|---|---|
| Default button height ("Export" in page header) | **38px** (`minHeight: 38`) | 36px | H | `src/theme/index.ts:110` |
| Outlined button hover bg | #F6F6F8 (`surfaceAlt`) | #F5F5F6 | M | `src/theme/index.ts:123`, `:128` |
| Button icon ↔ label | 6px icon margin + 2px gap ≈ 6–8px, fragile | 8px from one rule (icon margin 0 + `gap: 8`) | L | `src/theme/index.ts:111` |
| Small button ("Customize", toolbar "Export") | 32px · **4px 10px** · 13/500 | 32px · 6px 12px · 13/500 | L | `src/theme/index.ts:114` |
| Side-panel action button ("Process into bill") | **40px**, 8px 18px | 36px · 8px 14px (or the lg spec 44px · 8px 16px) | M | `src/components/fas/DrawerFooter.tsx:7-15` |
| Cancel button border | `ink500` #AEAEB2 | #E6E6E7 (majority) | L, conflict §10.1 | `src/components/fas/DrawerFooter.tsx:19-20` |
| Icon buttons (four sizes, two radii) | Notifications 30px r8 · Filters 32px r6 · FA details/fee 34px r6 · Close 32px r6 | 32px r8 (or 28px r6). Pick one | M | `src/components/layout/TopBar.tsx:109`, `src/components/fas/FranchiseInfoButton.tsx:193-194`, `src/components/fas/FranchiseDetailHeader.tsx:252`, `src/components/fas/InvoiceDocDrawer.tsx:48` |
| "%" fee select trigger | **34px**, padding 0 8px 0 12px | 32 or 36px | M | `src/components/fas/FranchiseDetailHeader.tsx:252` |
| Layout A/B/C segmented items | **26px** items, container bg #F5F5F6 | 28px items, container #FFFFFF (it differs from the period segment beside it) | L | `src/components/layout/LayoutVariantToggle.tsx:50`, `:64` |
| Pagination arrow ring | 1px #E6E6E7 | 1px #D0CFD2 (§3 `strokeStrong`) | L | `src/components/fas/SheetTable.tsx:440-450` |

## 2. Inputs

| Element | Current | Spec | Sev | Source |
|---|---|---|---|---|
| Toolbar search ("Search invoice or customer") | **40px** root, inner padding 6px 12px | 36px toolbar control (§6) | M | `src/theme/index.ts:172` + caller sx |
| Default text field | 38px (`8px 14px`, height 20) | 44px · 10px 14px · 16/24 for drawer/modal fields (§6) | M | `src/theme/index.ts:171` |
| Input hover border | `ink400` #D0CFD2 | #AEAEB2 | L | `src/theme/index.ts:165` |
| Focus | 1px green border only. `shadows.focusRing` is defined in `tokens.ts:64` but never applied | 4px brand@10% ring (DS repos). Conflict §10.2 | L | `src/theme/index.ts:166` |

## 3. Tables (layout C sheet)

| Element | Current | Spec | Sev | Source |
|---|---|---|---|---|
| Cell horizontal padding | **16px** (`px: 2`) | **24px** (4 of 4 data-table repos) | H | `src/components/fas/SheetTable.tsx:77`, `:83` |
| Row rule | **#EEEEEF** (`lineSoft`), with #F4F4F5 (`lineFaint`) inside groups | #E6E6E7, the same as every other stroke | M | `src/components/fas/SheetTable.tsx:86`, `:301` |
| Header text | 13 / 500 / #86868B | 12 / 500 / 18 #5B5B5F | M | `src/theme/index.ts:333-343` |
| **Header style conflict** | SheetTable's `headSx` asks for an #F6F6F8 bg, 12px and `py: 1.25`, but the theme's `MuiTableHead` override wins (white, 13px, 14px). Two sources of truth | Keep one. The white header is correct per §9 | M | `src/components/fas/SheetTable.tsx:71-80` vs `src/theme/index.ts:331-345` |
| Header / row height | 47 / 49px | 44–48 / 48px | L | as above |
| Checkbox | 18px · **1.5px** #D0CFD2 · radius **6** | 16–18px · 1px · radius 4 (§2 `xs`) | M | `src/components/ui/TableCheckbox.tsx:10-13` |
| Theme default cell padding | `16px 20px` / small `10px 14px`. Neither matches what renders here or the spec | 12px 24px | L | `src/theme/index.ts:358-360` |

## 4. Chips / pills

There are four pill shapes on one screen. The spec has one: **22px · 2px 8px · radius 16 · 12/500/18** (§7).

| Element | Current | Sev | Source |
|---|---|---|---|
| Status ("Not billed", "Paid", "To bill") | 24px · 0 8px · **radius 6** · 13/400 | **H** (table cell + drawer header) | `src/components/ui/StatusChip.tsx:37-39`, `:53` |
| "Royalty 25%" | 22px · 0 10px · radius 999 · 12/500 | L (padding only) | `src/components/fas/FranchiseDetailHeader.tsx:347` |
| "8 companies" | 18px · 0 6px · radius 6 · **11px**/400 | M | `src/components/fas/FranchiseDetailHeader.tsx:346` |
| Count "241" | 24px · 0 8px · radius 999 · 12/500 | L | filter trigger badge |
| MUI Chip default | 24px, sm 20px | L | `src/theme/index.ts:286-288` |

## 5. Containers & surfaces

| Element | Current | Spec | Sev | Source |
|---|---|---|---|---|
| Tooltip | radius **6** · padding **6px 10px** | radius 8 · 8px 12px (5 of 5) | M | `src/theme/index.ts:370` |
| Dialog action gap | **4px** | 12px | M | `src/theme/index.ts:380` |
| Drawer header horizontal padding | **16px** (`px: 2`), 60px tall | 24px (EDGE/FG/AI; LR uses 20) | M | `src/components/fas/InvoiceDocDrawer.tsx:46` |
| Card / outlined Paper / TableContainer radius | **12** (`radius.lg`) | 8. Reserve 12 for modals | M | `src/theme/index.ts:295`, `:300`, `:328` |
| Franchise rail bg | #FAFAFA | #FFFFFF page, or #F5F5F6 as the muted surface. #FAFAFA is a hover tone | L | `src/components/fas/FranchiseTilesColumn.tsx:190-192` |
| Franchise row left padding | **29px** (32 − 3px active bar) | Keep it on the 4px grid. Draw the bar with an inset `box-shadow` instead | L | `src/components/fas/FranchiseTilesColumn.tsx:603` |
| Near-duplicate greys | `surface` #F5F5F6, `surfaceAlt` #F6F6F8, `rowHover`/`totalFill` #FAFAFA, `lineFaint` #F4F4F5, `lineSoft` #EEEEEF | Collapse to `surfaceMuted` #F5F5F6 + `rowHover` #FAFAFA + `stroke` #E6E6E7 | M | `src/theme/tokens.ts:24-30` |
| Payment-method tags in the invoice doc | **2px** radius, 0.54px border (doc scaled) | 4px | L | `src/components/fas/InvoiceDocument.tsx:144` |

## 6. Off-scale values found on the page

| Value | Where |
|---|---|
| 2px gap | buttons, `MuiToggleButtonGroup` (`src/theme/index.ts:111`, `:427`) |
| 3px padding | segmented containers (spec allows 2–3) |
| 5px padding | small IconButtons (MUI default) |
| 10px padding | rail header `10px 32px`, total row `10px 16px`, filter bar `10px 0`, small button `4px 10px` |
| 29px padding | franchise rows |
| 1.5px border | checkboxes |

---

## Top 10 fixes, ranked by visibility

1. **Table cell padding 16 → 24px** (`SheetTable.tsx:77,83`). Every row on screen.
2. **Status chip → pill:** radius 6 → 16, 2px 8px, 12/500 (`StatusChip.tsx:37-53`). Every row plus the drawer.
3. **Default button 38 → 36px** (`theme/index.ts:110`). Every primary and secondary button.
4. **Row rule #EEEEEF → #E6E6E7.** Remove the second header style (`SheetTable.tsx:71-85`, `theme/index.ts:333-343`).
5. **Unify icon buttons** to 32px with radius 8 (TopBar, FranchiseInfoButton, FranchiseDetailHeader, InvoiceDocDrawer).
6. **Card/Paper/TableContainer radius 12 → 8** (`theme/index.ts:295,300,328`).
7. **Tooltip radius 8, padding 8px 12px; dialog action gap 12** (`theme/index.ts:370,380`).
8. **Toolbar search 40 → 36px; side-panel actions 40 → 36px** (`DrawerFooter.tsx:8`).
9. **Drawer header padding 16 → 24px** (`InvoiceDocDrawer.tsx:46`).
10. **Checkbox 1px border, radius 4; collapse the grey tokens** (`TableCheckbox.tsx:10-13`, `tokens.ts:24-30`).
