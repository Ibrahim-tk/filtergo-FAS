# Micro-design source of truth (temporary)

Derived from static source analysis of 5 sibling repos (no code executed). It covers only the details: padding, gaps, radius, surface colors and strokes. Layout is out of scope.

| Key | Repo | Stack | Brand |
|---|---|---|---|
| **EDGE** | `Edge-main` | MUI 5 theme + `DESIGN.md` | tenant: #146DFF / FilterGo #2DA551 |
| **PP** | `payment-portal` (`signal-design-system/`) | MUI 5 + DS packages | #2DA551 |
| **FG** | `filtergo-proposal-tweaks` | Tailwind v4, Figma export | #2DA551 |
| **AI** | `active-inactive-company` | Tailwind v4 | #146DFF |
| **LR** | `leads-revamp` | plain CSS | #146DFF |

**Rule used:** majority wins. Ties are broken by PP's declared DS, then EDGE's theme. Every value cites at least one repo `file:line`. Brand colour is tenant-swapped, so for FAS read "brand" as `#2DA551`.

---

## 1. Spacing / gap scale

**Allowed:** `2 · 4 · 6 · 8 · 12 · 16 · 20 · 24 · 32` px. `10px` appears (EDGE ×143, PP ×21) but every repo flags it as drift. Treat it as off-scale.

| Use | Value | Evidence |
|---|---|---|
| Icon ↔ label (buttons, inputs, menu items) | **8px** | EDGE `muiButton.js:5-46` (MUI default), PP `muiButton.js:9-59`, FG `ContractPaymentsPage.tsx:1150`, AI `PropertyLeadActivities.tsx:227`, LR `index.css:218` |
| Label ↔ field | **6px** | EDGE `muiInputLabel.js:3-13`, PP `portalFormFieldStyles.js:34`, AI `EditCompanyModal.tsx:158`, LR `index.css:3860` |
| Button groups / dialog + drawer action rows | **12px** | EDGE `deleteRunsheetModal.style.js:22`, PP `InviteUserDrawer.jsx:379`, AI `EditCompanyModal.tsx:190`, LR `index.css:793` |
| Chip internal / tight meta | **4px** | EDGE `muiChip.js:5`, PP `muiChip.js:7`, AI `PendingStatusBadge.tsx:105`, LR `index.css:555` |
| Toolbar groups, tab gap, form rows | **16px** | FG `CreateProposalDrawer.tsx:414`, AI `PropertyLeadActivities.tsx:493`, LR `index.css:380` |
| Drawer/form sections | **24px** | EDGE `paymentsDrawer.styles.js:49`, PP `InviteUserDrawer.jsx:240`, AI `CreatePropertyDrawer.tsx:257` |

## 2. Radius

| Token | px | Used for | Evidence |
|---|---|---|---|
| `xs` | 4 | checkbox, tiny icon buttons | PP `muiCheckbox.js:8`, LR `index.css:529`, FG `ContractCreationPage.tsx:1104` |
| `sm` | 6 | nested items: menu items, segmented inner, inline-edit, 28px icon buttons | FG `ContractPaymentsPage.tsx:400`, LR `index.css:710`, EDGE `table.styles.js:280` |
| `md` | **8** | **buttons, inputs, selects, cards, menus, tooltips, panels** (dominant everywhere: EDGE ×596, AI ×120, FG ×111) | EDGE `muiButton.js:9`, PP `radius.js:17`, FG/AI/LR throughout |
| `lg` | 12 | modals/dialogs only | EDGE `deleteRunsheetModal.style.js:16`, AI `EditCompanyModal.tsx:138`, LR `index.css:744`, PP `radius.js:23` |
| `pill` | 16 (or 999) | chips, badges, status pills | AI `PendingStatusBadge.tsx:105`, LR `index.css:557`, FG `MobilePaymentsScreen.tsx:503`, EDGE `muiChip.js` (MUI default) |
| round | 50% | avatars, pagination buttons | EDGE `table.styles.js:216`, PP `ReportsPage.jsx:210`, LR `index.css:679` |

## 3. Stroke colours

| Token | Hex | Used for | Evidence |
|---|---|---|---|
| `stroke` | **#E6E6E7** | every divider, card/menu/modal border, input rest, table header **and row** rules (EDGE ×938, AI ×121, FG ×123, PP ×110, LR ×57) | EDGE `palette.js:35`, PP `colors.js:153`, FG `index.css:5`, LR `index.css:204` |
| `strokeStrong` | #D0CFD2 | dashed placeholders, pagination button ring | PP `ReportsPage.jsx:210`, LR `index.css:677`, EDGE `palette.js:36` |
| `strokeHover` | #AEAEB2 | input hover border, round-button ring | EDGE `muiTextField.js:65`, PP `muiTextField.js:68` |
| `strokeFocus` | brand (#2DA551) | input focus, active tab underline (2px) | PP `borders.js:45`, FG `ContractPaymentsPage.tsx:106` |
| `strokeError` | #B32318 / #DF372B | error inputs | EDGE `muiTextField.js:76`, AI `AffiliationSelect.tsx:191` |

There is **no lighter row rule** in 4 of 5 repos. Only LR uses a #F0F0F1 inner rule, and only for key/value rows (`index.css:3312`).

## 4. Surface colours

| Token | Hex | Used for | Evidence |
|---|---|---|---|
| `paper` | #FFFFFF | page, cards, table header **and** rows, menus, modals, drawers | all 5 |
| `surfaceMuted` | **#F5F5F6** | hover fill (buttons, menu items), inset/info panels, read-only fields, neutral chips | EDGE `palette.js:56`, PP `colors.js:175`, AI `EditCompanyModal.tsx:149`, FG `ContractPaymentsPage.tsx:965` |
| `rowHover` | #FAFAFA (≈ PP rgba(38,37,39,.02)) | table row hover | LR `index.css:501`, PP `InvoicesTable.jsx:41`. Conflict: EDGE/AI use #F5F5F6 |
| `brandSoft` | brand @10% | selected item, menu-item hover (FG) | FG `ContractPaymentsPage.tsx:348`, PP `colors.js:193` (#EFF8EF) |
| table header bg | **#FFFFFF** (not grey) | in 4 of 5 repos | EDGE `table.styles.js:34-53`, PP `InvoicesTable.jsx:169`, AI `ContactsTable.tsx:26`, LR `index.css:441` |

## 5. Buttons

| Size | Height | Padding | Font | Radius | Evidence |
|---|---|---|---|---|---|
| **md (default)** | **36px** | **8px 14px** | 14 / 500 / 20 | 8 | EDGE `muiButton.js:5-46`, PP `muiButton.js:9-59`, FG `ContractCreationPage.tsx:1270`, AI `mainPanelReadOnlyStyles.ts:3`, LR `index.css:197-212` (5 of 5) |
| sm | 32px | 6px 12px | 13 / 500 | 8 | LR `index.css:1924` |
| lg (form/checkout) | 44px | 8px 16px | 14–16 / 500 | 8 | FG `AddPaymentMethodModal.tsx:356`, PP `PaymentMethodModal.jsx:336` |

- **Primary:** brand bg + 1px brand border. Shadow `0 1px 2px rgba(16,24,40,.05)` (FG, LR, AI).
- **Secondary (outlined):** #FFFFFF bg, 1px **#E6E6E7** border (FG, AI, LR) and **hover #F5F5F6** (EDGE, PP, FG, AI). Conflict: EDGE/PP DS use a #AEAEB2 border.
- **Icon button:** 32px with 8px radius, or 28px with 6px radius. Pagination uses a 32px circle with a 1px #D0CFD2 or #AEAEB2 ring.
- **Segmented control:** container 1px #E6E6E7, radius 8, padding 2–3px. Items 28px tall, radius 6 (FG `ContractPaymentsPage.tsx:388-416`, LR `index.css:289-311`, PP `PortalShell.jsx:143-185`).

## 6. Inputs

| Kind | Height | Padding | Radius | Evidence |
|---|---|---|---|---|
| Form field (drawer/modal) | **44px** | **10px 14px**, text 16/24 | 8 | EDGE `muiTextField.js:3-116`, PP `muiTextField.js:6-85`, FG `ContractPaymentsPage.tsx:106`, AI `EditDealDrawer.tsx:40` |
| Toolbar search / filter | **36px** | 0 14px (icon gap 8) | 8 | EDGE `search/index.jsx:13-26`, AI `PropertiesDataSection.tsx:199`, LR `index.css:384-408`, FG `ContractCreationPage.tsx:1322` |
| Dense inline | 32px | 0 8–10px | 6 | LR `index.css:3424-3499` |

- **Border:** #E6E6E7 at rest. Hover is #AEAEB2 (EDGE, PP). Focus is a 1px brand border.
- **Focus ring:** `0 0 0 4px brand@10%`. The DS repos (EDGE, PP) use it. FG, AI and LR change only the border colour.

## 7. Chips / badges / status pills

**22px · 2px 8px · radius 16 · 12 / 500 / 18** (5 of 5): AI `PendingStatusBadge.tsx:105`, LR `index.css:551-575`, FG `MobilePaymentsScreen.tsx:503`, EDGE `Header.jsx:67`, PP `NewSiteBadge.jsx:11-36`. Colours are a tinted bg with darker text, and there is no border.

## 8. Containers

| Kind | bg | Border | Radius | Padding | Shadow | Evidence |
|---|---|---|---|---|---|---|
| Card | #FFF | 1px #E6E6E7 | **8** | 16 (or 24) | none | EDGE `HitDutyInformation.style.js:80-84`, FG `ContractSigneesPage.tsx:26`, LR `index.css:1770` |
| Inset panel | #F5F5F6 | none | 8 | 12px 16px / 16 | none | AI `EditCompanyModal.tsx:149`, EDGE `paymentsDrawer.styles.js:153`, FG `ContractPaymentsPage.tsx:965` |
| Menu / popover | #FFF | 1px #E6E6E7 | 8 | list 4px 0, items 8–10px 12–14px | dropdown | EDGE `dispatchStyles.js:456`, AI `companyActions.tsx:106`, FG `ContractPaymentsPage.tsx:338` |
| Modal | #FFF | none (header/footer rules #E6E6E7) | **12** | **24** | `0 20 24 -4 / 0 8 8 -4 rgba(16,24,40,…)` | EDGE `deleteRunsheetModal.style.js:4-27`, AI `EditCompanyModal.tsx:137-139`, LR `index.css:728-746` |
| Drawer | #FFF | header bottom and footer top 1px #E6E6E7 | 0 | **header 16–24px 24px; footer 16px 24px, gap 12** | left shadow | EDGE `paymentsDrawer.styles.js:16-52`, FG `CreateProposalDrawer.tsx:404`, LR `index.css:5412-5453` |
| Tooltip | #262527 / #000 | none | **8** | **8px 12px** | — | EDGE `muiTooltip.js:3-15`, PP `muiTooltip.js:7-22`, AI `PendingStatusBadge.tsx:83`, FG `ContractCreationPage.tsx:1064` (5 of 5) |

## 9. Tables

| Part | Value | Evidence |
|---|---|---|
| Cell horizontal padding | **24px** (4 of 4 data-table repos) | EDGE `table.styles.js:56-76`, PP `InvoicesTable.jsx:238`, AI `PropertiesDataSection.tsx:291`, LR `index.css:441-516` |
| Header | **44–48px**, #FFFFFF bg, **12 / 500 / 18 #5B5B5F** | EDGE `muiTableCell.js:3-12`, AI `ContactsTable.tsx:31`, LR `index.css:441-516` |
| Row | 48px (EDGE, LR) / 52px (AI, PP) | same |
| Row rule | **1px #E6E6E7** | all |
| Row hover | #F5F5F6 (EDGE, AI) or #FAFAFA (LR, PP). Conflict | above |

## 10. Conflicts across repos (decide once)

1. **Secondary button border.** #E6E6E7 (FG, AI, LR) vs #AEAEB2 (EDGE/PP DS). Majority is #E6E6E7.
2. **Input focus ring.** A 4px brand@10% ring (EDGE, PP) vs border-only (FG, AI, LR).
3. **Row hover.** #F5F5F6 vs #FAFAFA.
4. **Primary hover (green).** #259647 (FG) vs #027A48 (PP DS) vs #248F44 (EDGE tenant).
5. **Modal radius.** 12 (4 repos) vs 16 (PP app, which breaks its own DS).
6. **Menu shadow.** `0 4px 16px rgba(0,0,0,.12)` (FG, AI) vs `0 12px 16px -4px / 0 4px 6px -2px rgba(16,24,40,…)` (EDGE/PP DS).
